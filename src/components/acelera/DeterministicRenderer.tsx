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

  if (isTweet) {
    return (
      <div className={cn("w-full h-full bg-slate-900 flex items-center justify-center p-4", className)}>
        <TwitterPostPreview 
          name={data.name}
          handle={data.handle}
          content={data.content}
          avatarUrl={data.avatar_url}
          className="w-full shadow-xl border-white/5"
        />
      </div>
    );
  }

  // Founder Native Style: Fundo branco, tipografia limpa, proporção 4:5 ou 1:1
  return (
    <div className={cn("w-full h-full bg-white text-slate-900 flex flex-col p-8 font-sans", className)}>
      <div className="flex items-center gap-3 mb-6">
        <div className="size-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden">
          {data.avatar_url ? (
            <img src={data.avatar_url} alt={data.name} className="size-full object-cover" />
          ) : (
            <span className="text-slate-400 font-bold text-xl">{data.name?.charAt(0)}</span>
          )}
        </div>
        <div className="flex flex-col">
          <span className="font-bold text-slate-900 text-lg leading-tight">{data.name}</span>
          <span className="text-slate-400 text-sm">{data.handle}</span>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center">
        <p className="text-2xl md:text-3xl font-medium leading-snug whitespace-pre-wrap text-slate-800">
          {data.content}
        </p>
      </div>

      <div className="mt-6 pt-6 border-t border-slate-100 flex justify-between items-center opacity-30">
        <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Thought Leadership</span>
        <div className="size-6 bg-slate-200 rounded" />
      </div>
    </div>
  );
}
