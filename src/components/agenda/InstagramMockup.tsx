/**
 * InstagramMockup — preview realista de um post no feed.
 * Não é pixel-perfect (evita parecer clone), mas comunica claramente
 * como o post vai aparecer no Instagram.
 */
import { Heart, MessageCircle, Send, Bookmark, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  username?: string;
  avatarUrl?: string | null;
  imageUrl: string | null;
  imageLoading?: boolean;
  caption: string;
  hashtags: string[];
  postType?: "feed" | "reels" | "story";
}

export function InstagramMockup({
  username = "dsv.solucao",
  avatarUrl,
  imageUrl,
  imageLoading,
  caption,
  hashtags,
  postType = "feed",
}: Props) {
  const aspectClass = postType === "feed" ? "aspect-[4/5]" : "aspect-[9/16]";
  const truncatedCaption = caption.length > 120 ? caption.slice(0, 120) + "…" : caption;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
      {/* Header */}
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <div className="grid size-8 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-amber-400 via-pink-500 to-purple-600 p-[2px]">
          <div className="grid size-full place-items-center overflow-hidden rounded-full bg-background">
            {avatarUrl ? (
              <img src={avatarUrl} alt={username} className="size-full object-cover" />
            ) : (
              <span className="text-[10px] font-bold text-foreground">DSV</span>
            )}
          </div>
        </div>
        <div className="flex-1 leading-tight">
          <div className="text-xs font-semibold">{username}</div>
          <div className="text-[10px] text-muted-foreground">Patrocinado</div>
        </div>
        <MoreHorizontal className="size-4 text-muted-foreground" />
      </div>

      {/* Image */}
      <div
        className={cn(
          "relative w-full overflow-hidden bg-muted",
          aspectClass,
        )}
      >
        {imageLoading ? (
          <div className="grid size-full place-items-center">
            <div className="text-center">
              <div className="mx-auto mb-2 size-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              <p className="text-xs text-muted-foreground">Gerando imagem…</p>
            </div>
          </div>
        ) : imageUrl ? (
          // eslint-disable-next-line jsx-a11y/img-redundant-alt
          <img
            src={imageUrl}
            alt="Preview do post"
            className="size-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="grid size-full place-items-center bg-gradient-to-br from-blue-900/20 via-blue-700/10 to-amber-500/10">
            <div className="px-6 text-center">
              <div className="mx-auto mb-2 grid size-12 place-items-center rounded-full bg-amber-500/20 text-amber-600">
                📷
              </div>
              <p className="text-xs font-medium text-muted-foreground">
                Sem imagem ainda
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground/70">
                Use "Gerar com IA" ou faça upload
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Action bar */}
      <div className="flex items-center gap-3 px-3 py-2">
        <Heart className="size-5" />
        <MessageCircle className="size-5" />
        <Send className="size-5" />
        <Bookmark className="ml-auto size-5" />
      </div>

      {/* Likes + caption */}
      <div className="space-y-1 px-3 pb-3">
        <p className="text-xs font-semibold">1.234 curtidas</p>
        <p className="text-xs leading-relaxed">
          <span className="font-semibold">{username}</span>{" "}
          <span className="whitespace-pre-line">{truncatedCaption}</span>
          {caption.length > 120 && (
            <span className="text-muted-foreground"> mais</span>
          )}
        </p>
        {hashtags.length > 0 && (
          <p className="text-xs text-blue-600 dark:text-blue-400">
            {hashtags.slice(0, 6).join(" ")}
            {hashtags.length > 6 && " …"}
          </p>
        )}
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
          há alguns segundos
        </p>
      </div>
    </div>
  );
}
