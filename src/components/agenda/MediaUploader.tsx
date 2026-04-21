import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { validateMedia } from "@/lib/media-validation";
import type { PostType } from "@/lib/agenda-api";
import { toast } from "sonner";

interface Props {
  postType: PostType;
  mediaUrl: string | null;
  mediaType: string | null;
  onChange: (url: string | null, mime: string | null) => void;
}

export function MediaUploader({ postType, mediaUrl, mediaType, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  async function handleFile(file: File) {
    setErrors([]);
    setUploading(true);
    try {
      const result = await validateMedia(file, postType);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
      const path = `${auth.user.id}/${crypto.randomUUID()}.${ext}`;

      let lastErr: Error | null = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        const { error } = await supabase.storage
          .from("post-media")
          .upload(path, file, { contentType: result.meta.mime, cacheControl: "3600" });
        if (!error) {
          lastErr = null;
          break;
        }
        lastErr = new Error(error.message);
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
      if (lastErr) throw lastErr;

      const url = `post-media/${path}`;
      onChange(url, result.meta.mime);
      const { data: signed } = await supabase.storage
        .from("post-media")
        .createSignedUrl(path, 3600);
      setPreviewUrl(signed?.signedUrl ?? null);
      toast.success("Mídia enviada");
    } catch (e) {
      setErrors([(e as Error).message]);
    } finally {
      setUploading(false);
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
        accept="image/jpeg,image/png,video/mp4,video/quicktime"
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
            <Button size="sm" variant="ghost" onClick={clear} type="button">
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
          <Upload className="size-4" />
          {uploading ? "Enviando..." : "Enviar mídia"}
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
