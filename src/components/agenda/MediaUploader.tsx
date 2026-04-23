import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Upload, X, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { validateMedia } from "@/lib/media-validation";
import { normalizeImage, fileChecksum } from "@/lib/image-normalizer";
import type { PostType } from "@/lib/agenda-api";
import { toast } from "sonner";

interface Props {
  postType: PostType;
  mediaUrl: string | null;
  mediaType: string | null;
  onChange: (url: string | null, mime: string | null) => void;
}

type Stage = "idle" | "validating" | "normalizing" | "uploading" | "verifying";

const UPLOAD_RETRIES = 3;
const VERIFY_RETRIES = 3;

async function delay(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

/**
 * Faz HEAD na signed URL para confirmar que o arquivo está acessível
 * e que o tamanho bate com o esperado. Retenta com backoff curto
 * porque storage pode demorar alguns ms para propagar.
 */
async function verifyUpload(url: string, expectedBytes: number): Promise<{ ok: boolean; reason?: string }> {
  for (let attempt = 1; attempt <= VERIFY_RETRIES; attempt++) {
    try {
      const res = await fetch(url, { method: "HEAD", cache: "no-store" });
      if (res.ok) {
        const len = Number(res.headers.get("content-length") ?? "0");
        if (len > 0 && Math.abs(len - expectedBytes) > 1024) {
          // diferença > 1KB indica truncamento
          return { ok: false, reason: `Tamanho remoto (${len}) difere do esperado (${expectedBytes})` };
        }
        const ct = res.headers.get("content-type") ?? "";
        if (!ct.startsWith("image/") && !ct.startsWith("video/") && !ct.includes("octet-stream")) {
          return { ok: false, reason: `Content-Type inesperado: ${ct}` };
        }
        return { ok: true };
      }
    } catch {
      // tenta de novo
    }
    await delay(400 * attempt);
  }
  return { ok: false, reason: "Arquivo não ficou acessível após upload" };
}

export function MediaUploader({ postType, mediaUrl, mediaType, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [errors, setErrors] = useState<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const uploading = stage !== "idle";

  function stageLabel(): string {
    switch (stage) {
      case "validating":
        return "Validando arquivo...";
      case "normalizing":
        return "Otimizando imagem...";
      case "uploading":
        return "Enviando...";
      case "verifying":
        return "Verificando integridade...";
      default:
        return "Enviar mídia";
    }
  }

  async function handleFile(rawFile: File) {
    setErrors([]);
    setStage("validating");

    try {
      // 1. Validação inicial (MIME / tamanho / dimensões / duração)
      const result = await validateMedia(rawFile, postType);
      if (!result.ok) {
        // Se a única falha for proporção e for imagem, tentamos normalizar
        const onlyAspect = result.errors.every((e) => e.includes("Proporção"));
        const isImage = result.meta.mime.startsWith("image/");
        if (!(onlyAspect && isImage)) {
          setErrors(result.errors);
          return;
        }
      }

      const isImage = result.meta.mime.startsWith("image/");
      const isVideo = result.meta.mime.startsWith("video/");
      if (!isImage && !isVideo) {
        setErrors(["Tipo de arquivo não suportado"]);
        return;
      }

      // 2. Normalização (apenas imagem)
      let fileToUpload: File = rawFile;
      let finalMime = result.meta.mime;

      if (isImage) {
        setStage("normalizing");
        try {
          const normalized = await normalizeImage(rawFile, postType);
          fileToUpload = normalized.file;
          finalMime = normalized.mime;
        } catch (e) {
          setErrors([`Falha ao normalizar imagem: ${(e as Error).message}`]);
          return;
        }
      }

      // 3. Auth
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");

      // 4. Checksum local (para sanity check)
      const expectedChecksum = await fileChecksum(fileToUpload);
      const expectedSize = fileToUpload.size;

      // 5. Upload com retry exponencial
      setStage("uploading");
      const ext = isImage ? "jpg" : (rawFile.name.split(".").pop()?.toLowerCase() ?? "bin");
      const path = `${auth.user.id}/${crypto.randomUUID()}.${ext}`;

      let uploadErr: Error | null = null;
      for (let attempt = 1; attempt <= UPLOAD_RETRIES; attempt++) {
        const { error } = await supabase.storage
          .from("post-media")
          .upload(path, fileToUpload, {
            contentType: finalMime,
            cacheControl: "3600",
            upsert: false,
          });
        if (!error) {
          uploadErr = null;
          break;
        }
        uploadErr = new Error(error.message);
        // remove possível upload parcial antes do retry
        await supabase.storage.from("post-media").remove([path]).catch(() => {});
        await delay(600 * attempt);
      }
      if (uploadErr) throw new Error(`Upload falhou após ${UPLOAD_RETRIES} tentativas: ${uploadErr.message}`);

      // 6. Verificação pós-upload (HEAD)
      setStage("verifying");
      const { data: signed, error: signErr } = await supabase.storage
        .from("post-media")
        .createSignedUrl(path, 3600);

      if (signErr || !signed?.signedUrl) {
        // limpa o que subiu
        await supabase.storage.from("post-media").remove([path]).catch(() => {});
        throw new Error(`Falha ao gerar URL de verificação: ${signErr?.message ?? "desconhecido"}`);
      }

      const verify = await verifyUpload(signed.signedUrl, expectedSize);
      if (!verify.ok) {
        await supabase.storage.from("post-media").remove([path]).catch(() => {});
        throw new Error(`Integridade falhou: ${verify.reason}`);
      }

      // 7. Sucesso
      const url = `post-media/${path}`;
      onChange(url, finalMime);
      setPreviewUrl(signed.signedUrl);
      toast.success(
        isImage
          ? `Imagem enviada (${(expectedSize / 1024).toFixed(0)}KB, otimizada)`
          : "Mídia enviada",
      );

      // log discreto pra debug
      console.info("[upload] ok", {
        path,
        size: expectedSize,
        mime: finalMime,
        checksum: expectedChecksum.slice(0, 12),
      });
    } catch (e) {
      const msg = (e as Error).message;
      setErrors([msg]);
      toast.error(msg);
    } finally {
      setStage("idle");
    }
  }

  function clear() {
    onChange(null, null);
    setPreviewUrl(null);
    setErrors([]);
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = "";
        }}
      />
      {mediaUrl ? (
        <div className="relative rounded-md border border-border p-2">
          <div className="flex items-center gap-2">
            {mediaType?.startsWith("video/") ? (
              <div className="grid size-20 place-items-center rounded bg-muted text-xs">vídeo</div>
            ) : previewUrl ? (
              <img src={previewUrl} alt="" className="size-20 rounded object-cover" />
            ) : (
              <div className="size-20 rounded bg-muted" />
            )}
            <div className="flex-1 text-xs text-muted-foreground">
              <p className="font-mono break-all">{mediaUrl}</p>
            </div>
            <Button size="sm" variant="ghost" onClick={clear} type="button" disabled={uploading}>
              <X className="size-4" />
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="w-full"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
          {stageLabel()}
        </Button>
      )}
      {errors.length > 0 && (
        <ul className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
          {errors.map((e, i) => (
            <li key={i}>• {e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
