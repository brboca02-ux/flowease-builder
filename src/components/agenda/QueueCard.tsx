import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Minus,
  PauseCircle,
  PencilLine,
  Plus,
   Rocket,
   Lock
 } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { Link } from "@tanstack/react-router";
import { CATEGORY_META, useResolvedMediaUrl, type ContentCategory, type Post } from "@/lib/agenda-api";
import { PostStatusBadge } from "./PostStatusBadge";
import { formatInTimeZone } from "date-fns-tz";
import { ptBR } from "date-fns/locale";

interface Props {
  post: Post;
  tz: string;
  isFirst: boolean;
  isLast: boolean;
  conflict: boolean;
  busy: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onShift: (minutes: number) => void;
  onPublishNow: () => void;
  onPause: () => void;
}

/**
 * Card glassmorphism azul/dourado da Fila (timeline pipeline).
 * Mostra mockup mini, status, hora e ações rápidas.
 */
export function QueueCard({
  post,
  tz,
  isFirst,
  isLast,
  conflict,
  busy,
  onMoveUp,
  onMoveDown,
  onShift,
  onPublishNow,
  onPause,
}: Props) {
  const { data: mediaUrl } = useResolvedMediaUrl(post);
  const cat = post.content_category as ContentCategory | null;
  const meta = cat ? CATEGORY_META[cat] : null;
  const captionPreview = post.caption.replace(/\s+/g, " ").trim().slice(0, 90);
  const noMedia = !post.media_url;
  const isPulsing = post.status === "in_transit" || post.status === "publishing";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className={`relative flex gap-3 overflow-hidden rounded-xl border p-3 backdrop-blur-md transition-all ${
        conflict
          ? "border-destructive/60 bg-destructive/5"
          : "border-white/10 bg-gradient-to-br from-[#0F1B3D]/85 via-[#16264F]/80 to-[#1E3A8A]/70"
      } ${isPulsing ? "ring-1 ring-blue-400/40" : ""}`}
      style={{
        boxShadow: conflict
          ? undefined
          : "0 4px 24px -8px rgba(30, 58, 138, 0.45), inset 0 1px 0 rgba(201, 168, 76, 0.15)",
      }}
    >
      {/* Borda dourada decorativa */}
      {!conflict && (
        <span className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-[#C9A84C] to-transparent" />
      )}

      {/* Miniatura / placeholder */}
      <div className="relative shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black/30" style={{ width: 64, height: 80 }}>
        {mediaUrl ? (
          <img src={mediaUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-amber-300/80">
            <ImageIcon className="size-5" />
            <span className="text-[8px] font-bold uppercase tracking-wider">Sem mídia</span>
          </div>
        )}
        {noMedia && (
          <span className="absolute inset-x-0 bottom-0 bg-amber-500/90 py-0.5 text-center text-[8px] font-black uppercase text-amber-950">
            ⚠ visual
          </span>
        )}
      </div>

      {/* Conteúdo */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-bold text-[#C9A84C]">
            {formatInTimeZone(new Date(post.scheduled_at!), tz, "HH:mm")}
          </span>
          <span className="text-[10px] uppercase tracking-wider text-white/50">
            {formatInTimeZone(new Date(post.scheduled_at!), tz, "dd/MM", { locale: ptBR })}
          </span>
          <PostStatusBadge status={post.status} />
          {meta && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
              style={{ background: `${meta.color}25`, color: meta.color }}
            >
              {meta.emoji} {meta.label}
            </span>
          )}
          {conflict && (
            <span className="rounded-full bg-destructive px-1.5 py-0.5 text-[9px] font-black uppercase text-destructive-foreground">
              ⚠ conflito
            </span>
          )}
        </div>

        <p className="line-clamp-2 text-xs leading-snug text-white/85">
          {captionPreview || <span className="italic text-white/40">Sem legenda</span>}
        </p>

        {/* Ações */}
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
           <AccessControl mode="disable">
             <button
               type="button"
               onClick={onMoveUp}
               disabled={isFirst || busy}
               className="grid size-7 place-items-center rounded-md border border-white/10 bg-white/5 text-white/80 transition hover:border-[#C9A84C]/60 hover:bg-[#C9A84C]/10 disabled:cursor-not-allowed disabled:opacity-30"
               title="Mover acima (troca horário com o anterior)"
             >
               <ArrowUp className="size-3.5" />
             </button>
           </AccessControl>
           <AccessControl mode="disable">
             <button
               type="button"
               onClick={onMoveDown}
               disabled={isLast || busy}
               className="grid size-7 place-items-center rounded-md border border-white/10 bg-white/5 text-white/80 transition hover:border-[#C9A84C]/60 hover:bg-[#C9A84C]/10 disabled:cursor-not-allowed disabled:opacity-30"
               title="Mover abaixo (troca horário com o próximo)"
             >
               <ArrowDown className="size-3.5" />
             </button>
           </AccessControl>
           <span className="mx-1 h-4 w-px bg-white/10" />
           <AccessControl mode="disable">
             <button
               type="button"
               onClick={() => onShift(-30)}
               disabled={busy}
               className="flex h-7 items-center gap-0.5 rounded-md border border-white/10 bg-white/5 px-2 text-[10px] font-semibold text-white/80 transition hover:border-[#C9A84C]/60 hover:bg-[#C9A84C]/10 disabled:cursor-not-allowed disabled:opacity-30"
               title="Antecipar 30 minutos"
             >
               <Minus className="size-3" />
               30min
             </button>
           </AccessControl>
           <AccessControl mode="disable">
             <button
               type="button"
               onClick={() => onShift(30)}
               disabled={busy}
               className="flex h-7 items-center gap-0.5 rounded-md border border-white/10 bg-white/5 px-2 text-[10px] font-semibold text-white/80 transition hover:border-[#C9A84C]/60 hover:bg-[#C9A84C]/10 disabled:cursor-not-allowed disabled:opacity-30"
               title="Adiar 30 minutos"
             >
               <Plus className="size-3" />
               30min
             </button>
           </AccessControl>
           <span className="mx-1 h-4 w-px bg-white/10" />
           <AccessControl mode="disable">
             <button
               type="button"
               onClick={onPublishNow}
               disabled={busy}
               className="flex h-7 items-center gap-1 rounded-md border border-[#C9A84C]/40 bg-gradient-to-r from-[#C9A84C]/20 to-[#E8C870]/20 px-2 text-[10px] font-bold text-[#F0D78C] transition hover:from-[#C9A84C]/35 hover:to-[#E8C870]/35 disabled:cursor-not-allowed disabled:opacity-30"
               title="Publicar imediatamente (próximo minuto cheio)"
             >
               <Rocket className="size-3" />
               Postar agora
             </button>
           </AccessControl>
           <AccessControl mode="disable">
             <Link
               to="/agenda/aprovacao"
               search={{ id: post.id }}
               className="flex h-7 items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 text-[10px] font-semibold text-white/80 transition hover:border-white/30 hover:bg-white/10"
               title="Editar este post"
             >
               <PencilLine className="size-3" />
               Editar
             </Link>
           </AccessControl>
           <AccessControl mode="disable">
             <button
               type="button"
               onClick={onPause}
               disabled={busy}
               className="flex h-7 items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 text-[10px] font-semibold text-white/70 transition hover:border-amber-400/40 hover:bg-amber-500/10 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-30"
               title="Pausar (volta para aprovação)"
             >
               <PauseCircle className="size-3" />
               Pausar
             </button>
           </AccessControl>
        </div>
      </div>
    </motion.div>
  );
}
