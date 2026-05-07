import { useRef, useState } from "react";
import { Upload, ImageOff, Loader2, RefreshCw } from "lucide-react";
import { uploadReferenceImage } from "@/lib/acelera-api";
import { toast } from "sonner";

interface Props {
  imageUrl: string | null;
  onChange: (url: string | null, type?: "visual_ref" | "brand_ref") => void;
  type?: "visual_ref" | "brand_ref";
  label?: string;
}

export function ReferenceUploader({ imageUrl, onChange, type = "visual_ref", label }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(file: File) {
    setBusy(true);
    try {
      const url = await uploadReferenceImage(file);
      onChange(url, type);
      toast.success(type === "brand_ref" ? "Referência de marca carregada" : "Imagem de referência carregada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha no upload");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-amber-500/20 bg-gradient-to-br from-slate-900/80 to-slate-950/80 p-5 shadow-[0_0_40px_-15px_rgba(212,175,55,0.35)] backdrop-blur">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300/90">
          ◆ {label || (type === "brand_ref" ? "Referência de Estilo da Marca" : "Bloco 1 — Imagem de Referência")}
        </h3>
        {imageUrl && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] font-medium text-white/70 transition hover:bg-white/10"
          >
            <RefreshCw className="size-3" /> trocar
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = "";
        }}
      />

      {!imageUrl ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="group relative flex aspect-square w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-xl border-2 border-dashed border-amber-400/30 bg-slate-950/60 transition hover:border-amber-300 hover:bg-slate-900/80 disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="size-8 animate-spin text-amber-300" />
          ) : (
            <>
              <div className="grid size-14 place-items-center rounded-full bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/30 transition group-hover:scale-110">
                <Upload className="size-6" />
              </div>
              <div className="text-center">
                <p className="font-mono text-xs font-bold uppercase tracking-wider text-amber-200">
                  {type === "brand_ref" ? "Adicionar Estilo Próprio" : "Carregar imagem base"}
                </p>
                <p className="mt-1 text-[10px] text-white/40">PNG · JPG · WEBP até 8MB</p>
              </div>
            </>
          )}
        </button>
      ) : (
        <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-amber-400/30 bg-slate-950">
          <img
            src={imageUrl}
            alt="Referência"
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
          {type === "visual_ref" && (
            <>
              <Annotation top="6%" left="6%" label="Logo" pos="tl" />
              <Annotation top="40%" right="4%" label="Apresentador" pos="r" />
              <Annotation top="22%" left="50%" label="Headline + Sub" pos="c" />
              <Annotation bottom="8%" left="50%" label="Botão CTA" pos="b" />
            </>
          )}
        </div>
      )}

      {!imageUrl && (
        <p className="mt-3 flex items-center gap-1 text-[10px] text-white/40">
          <ImageOff className="size-3" /> Sem imagem, a IA não tem base de referência visual.
        </p>
      )}
    </div>
  );
}

function Annotation({
  top,
  left,
  right,
  bottom,
  label,
  pos,
}: {
  top?: string;
  left?: string;
  right?: string;
  bottom?: string;
  label: string;
  pos: "tl" | "r" | "c" | "b";
}) {
  return (
    <div
      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-md border border-amber-300/60 bg-slate-950/85 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-amber-200 shadow-lg shadow-amber-500/20 backdrop-blur"
      style={{ top, left, right, bottom }}
      data-pos={pos}
    >
      {label}
    </div>
  );
}
