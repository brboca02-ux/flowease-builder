import { MessageCircle, Heart, Share2, Repeat2, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

interface TwitterPostPreviewProps {
  name: string;
  handle: string;
  avatarUrl?: string;
  content: string;
  className?: string;
}

export function TwitterPostPreview({ name, handle, avatarUrl, content, className }: TwitterPostPreviewProps) {
  return (
    <div className={cn("bg-black border border-white/10 rounded-xl p-4 font-sans text-white max-w-md shadow-2xl", className)}>
      <div className="flex gap-3">
        <div className="size-10 rounded-full bg-slate-800 flex-shrink-0 overflow-hidden border border-white/5">
          {avatarUrl ? (
            <img src={avatarUrl} alt={name} className="size-full object-cover" />
          ) : (
            <div className="size-full flex items-center justify-center text-white/20 font-bold text-lg">
              {name.charAt(0)}
            </div>
          )}
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-0.5">
            <div className="flex items-center gap-1 min-w-0">
              <span className="font-bold truncate text-[15px]">{name}</span>
              <span className="text-white/50 text-[14px] truncate">{handle}</span>
              <span className="text-white/50 text-[14px]">· 2h</span>
            </div>
            <MoreHorizontal className="size-4 text-white/40" />
          </div>
          
          <p className="text-[15px] leading-normal mb-3 whitespace-pre-wrap">
            {content}
          </p>
          
          <div className="flex items-center justify-between text-white/40 max-w-[320px]">
            <div className="flex items-center gap-1.5 group cursor-pointer hover:text-sky-400 transition-colors">
              <div className="p-2 -m-2 rounded-full group-hover:bg-sky-400/10">
                <MessageCircle className="size-4" />
              </div>
              <span className="text-xs">12</span>
            </div>
            <div className="flex items-center gap-1.5 group cursor-pointer hover:text-emerald-400 transition-colors">
              <div className="p-2 -m-2 rounded-full group-hover:bg-emerald-400/10">
                <Repeat2 className="size-4" />
              </div>
              <span className="text-xs">4</span>
            </div>
            <div className="flex items-center gap-1.5 group cursor-pointer hover:text-rose-400 transition-colors">
              <div className="p-2 -m-2 rounded-full group-hover:bg-rose-400/10">
                <Heart className="size-4" />
              </div>
              <span className="text-xs">84</span>
            </div>
            <div className="flex items-center gap-1.5 group cursor-pointer hover:text-sky-400 transition-colors">
              <div className="p-2 -m-2 rounded-full group-hover:bg-sky-400/10">
                <Share2 className="size-4" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}