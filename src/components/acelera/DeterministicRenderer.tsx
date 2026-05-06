import { TwitterPostPreview } from "./TwitterPostPreview";
import { cn } from "@/lib/utils";

interface DeterministicRendererProps {
  data: {
    name: string;
    handle: string;
    content: string;
    type: string;
    template_slug: string;
    avatar_url?: string;
  };
  className?: string;
}

export function DeterministicRenderer({ data, className }: DeterministicRendererProps) {
  const isTweet = data.template_slug?.includes("tweet");

  // Proporção 4:5 para Founder Native ou 1:1 para Tweet
  const aspectRatioClass = isTweet ? "aspect-square" : "aspect-[4/5]";

  return (
    <div className={cn("w-full h-full bg-white flex items-center justify-center p-4", className)}>
      <div className={cn("w-full bg-white text-slate-900 flex flex-col p-8 font-sans shadow-2xl border border-slate-100", aspectRatioClass)}>
        <div className="flex items-center gap-3 mb-6">
          <div className="size-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
            {data.avatar_url ? (
              <img src={data.avatar_url} alt={data.name} className="size-full object-cover" />
            ) : (
              <span className="text-slate-400 font-bold text-xl">{data.name?.charAt(0)}</span>
            )}
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1">
              <span className="font-bold text-slate-900 text-[15px] leading-tight">{data.name}</span>
              {isTweet && <div className="size-3.5 bg-sky-500 rounded-full flex items-center justify-center text-[8px] text-white">✓</div>}
            </div>
            <span className="text-slate-500 text-[14px]">{data.handle}</span>
          </div>
        </div>

        <div className="flex-1 flex flex-col justify-start">
          <p className={cn(
            "font-normal leading-relaxed whitespace-pre-wrap text-slate-900",
            isTweet ? "text-lg" : "text-xl md:text-2xl"
          )}>
            {data.content}
          </p>
        </div>

        {!isTweet && (
          <div className="mt-6 pt-6 border-t border-slate-100 flex justify-between items-center opacity-40">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Founder Insights</span>
            <div className="size-5 bg-slate-200 rounded-sm" />
          </div>
        )}
        
        {isTweet && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex gap-6 text-slate-400">
             <div className="size-4 rounded-full border border-slate-200" />
             <div className="size-4 rounded-full border border-slate-200" />
             <div className="size-4 rounded-full border border-slate-200" />
          </div>
        )}
      </div>
    </div>
  );
}
