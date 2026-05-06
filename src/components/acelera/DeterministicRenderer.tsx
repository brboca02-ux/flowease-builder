import { cn } from "@/lib/utils";
import { CheckCircle2 } from "lucide-react";

interface DeterministicRendererProps {
  data: {
    name: string;
    handle: string;
    content: string;
    type: string;
    template_slug: string;
    avatar_url?: string;
    headline?: string;       // título em UPPERCASE (ex: "MITO QUE ATRAPALHA...")
    quote?: string;          // citação entre aspas (ex: '"Presença Digital é só..."')
    highlight?: string;      // palavra em vermelho (ex: "ERRADO")
    body?: string;           // parágrafo narrativo final
    likes?: number;
    comments?: number;
    shares?: number;
    liked_by?: string;       // nome do "curtido por"
  };
  className?: string;
}

export function DeterministicRenderer({ data, className }: DeterministicRendererProps) {
  const isTweet = data.template_slug?.includes("tweet");
  const aspectRatioClass = isTweet ? "aspect-square" : "aspect-[4/5]";
  
  // Detecção dinâmica: se temos headline/quote/body, usa layout estruturado.
  // Senão, faz parsing do `content` em [headline, quote, body].
  const hasStructured = !!(data.headline || data.quote || data.body);
  let headline = data.headline;
  let quote = data.quote;
  let highlight = data.highlight;
  let body = data.body;
  
  if (!hasStructured && data.content) {
    const lines = data.content.split(/\n+/).map(l => l.trim()).filter(Boolean);
    headline = lines[0]?.toUpperCase();
    quote = lines[1];
    body = lines.slice(2).join("\n\n");
  }
  
  // Detecta highlight automático em vermelho (palavra entre — XXX. ou caps no fim de linha)
  const renderQuote = () => {
    if (!quote) return null;
    const text = quote;
    const hl = highlight || (text.match(/—\s*([A-ZÁÊÔÃ]+)\s*\./)?.[1]);
    if (hl && text.includes(hl)) {
      const parts = text.split(hl);
      return (
        <>
          {parts[0]}
          <span className="text-red-600 font-bold">{hl}</span>
          {parts[1]}
        </>
      );
    }
    return text;
  };
  
  const initial = data.name?.charAt(0)?.toLowerCase() || "i";
  const likes = data.likes ?? 1247;
  const comments = data.comments ?? 89;
  const shares = data.shares ?? 42;
  const likedBy = data.liked_by || "marcos.silva";

  return (
    <div className={cn("w-full h-full bg-white flex items-center justify-center", className)}>
      <div className={cn(
        "w-full bg-white text-slate-900 flex flex-col font-sans",
        aspectRatioClass
      )} style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}>
        
        {/* Header: avatar + nome + handle */}
        <div className="flex items-center gap-3 px-8 pt-8 pb-4">
          <div className="size-14 rounded-full bg-slate-900 flex items-center justify-center overflow-hidden flex-shrink-0">
            {data.avatar_url ? (
              <img src={data.avatar_url} alt={data.name} className="size-full object-cover" />
            ) : (
              <span className="text-white font-bold text-2xl lowercase">{initial}</span>
            )}
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-slate-900 text-[20px] leading-tight">{data.name}</span>
              <CheckCircle2 className="size-4 text-sky-500 fill-sky-500" strokeWidth={0} />
              <span className="absolute"><span className="text-white text-[10px]">✓</span></span>
            </div>
            <span className="text-slate-500 text-[14px] leading-tight mt-0.5">
              {data.handle} · 2h
            </span>
          </div>
        </div>
        
        {/* Conteúdo principal */}
        <div className="flex-1 flex flex-col px-8 gap-4">
          {headline && (
            <h2 className="font-bold text-slate-900 text-[26px] leading-[1.15] uppercase tracking-tight">
              {headline}
            </h2>
          )}
          
          {quote && (
            <p className="text-slate-900 text-[20px] leading-snug font-normal">
              {renderQuote()}
            </p>
          )}
          
          {body && (
            <p className="text-slate-900 text-[20px] leading-snug font-normal whitespace-pre-wrap">
              {body}
            </p>
          )}
          
          {!headline && !quote && !body && data.content && (
            <p className="text-slate-900 text-[20px] leading-snug whitespace-pre-wrap">
              {data.content}
            </p>
          )}
        </div>
        
        {/* Footer: stats nativos */}
        <div className="px-8 pb-8 pt-4 mt-auto">
          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center gap-3 text-slate-500 text-[14px]">
              <span><span className="font-semibold text-slate-700">{likes.toLocaleString('pt-BR')}</span> curtidas</span>
              <span className="text-slate-300">·</span>
              <span><span className="font-semibold text-slate-700">{comments}</span> comentários</span>
              <span className="text-slate-300">·</span>
              <span><span className="font-semibold text-slate-700">{shares}</span> compart.</span>
            </div>
            <p className="text-slate-900 text-[13px] font-bold mt-2">
              Curtido por {likedBy} e outros
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
