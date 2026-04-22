import { useEffect, useState } from "react";
import type { Post } from "@/lib/agenda-api";
import { PostStatusBadge } from "./PostStatusBadge";
import { PostTimeline } from "./PostTimeline";
import { Image as ImageIcon, Video, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatScheduledLocal } from "@/lib/timezone";

interface Props {
  post: Post;
  tz: string;
  onClick: () => void;
  batchMode?: boolean;
  selected?: boolean;
}

export function PostCard({ post, tz, onClick, batchMode, selected }: Props) {
  const fmt = formatScheduledLocal(post.scheduled_at, tz);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group w-full rounded-md border bg-card p-2 text-left transition-all hover:border-primary hover:shadow-sm ${
        selected ? "border-primary ring-2 ring-primary/40" : "border-border"
      }`}
    >
      <div className="flex items-start gap-2">
        <Thumb url={post.media_url} type={post.media_type} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1">
            <PostStatusBadge status={post.status} />
            {batchMode && (
              <input
                type="checkbox"
                checked={selected ?? false}
                readOnly
                className="ml-auto"
              />
            )}
          </div>
          <p className="line-clamp-2 text-[11px] text-foreground">
            {post.caption || <span className="italic text-muted-foreground">sem legenda</span>}
          </p>
          {fmt && (
            <p className="text-[10px] text-muted-foreground">
              {fmt.time} · {fmt.offset}
            </p>
          )}
          <PostTimeline status={post.status} />
          {post.external_post_url && (
            <a
              href={post.external_post_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:underline"
            >
              <ExternalLink className="size-3" />
              Ver no Instagram
            </a>
          )}
        </div>
      </div>
    </button>
  );
}

function Thumb({ url, type }: { url: string | null; type: string | null }) {
  const [signed, setSigned] = useState<string | null>(null);
  useEffect(() => {
    if (!url) {
      setSigned(null);
      return;
    }
    let active = true;
    void (async () => {
      const m = url.match(/post-media\/(.+)$/);
      if (!m) {
        if (active) setSigned(url);
        return;
      }
      const { data } = await supabase.storage.from("post-media").createSignedUrl(m[1], 3600);
      if (active) setSigned(data?.signedUrl ?? null);
    })();
    return () => {
      active = false;
    };
  }, [url]);
  if (!url) {
    return (
      <div className="grid size-12 shrink-0 place-items-center rounded bg-muted text-muted-foreground">
        <ImageIcon className="size-4 opacity-40" />
      </div>
    );
  }
  if (!signed) return <div className="size-12 shrink-0 rounded bg-muted" />;
  if (type?.startsWith("video/")) {
    return (
      <div className="grid size-12 shrink-0 place-items-center rounded bg-muted">
        <Video className="size-4" />
      </div>
    );
  }
  return <img src={signed} alt="" className="size-12 shrink-0 rounded object-cover" />;
}
