import { cn } from "@/lib/utils";
 import { CheckCircle2, AlertCircle } from "lucide-react";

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
    prompt_hash?: string;    // ID do prompt para auditoria
  };
  className?: string;
}

export function DeterministicRenderer({ data, className }: DeterministicRendererProps) {
   const isTweet = data?.template_slug?.includes("tweet");
   const isWhatsApp = data?.template_slug?.includes("whatsapp");
   const aspectRatioClass = isTweet ? "aspect-square" : isWhatsApp ? "aspect-[9/16]" : "aspect-[4/5]";

    // Se houver uma imagem real, não devemos tentar renderizar como determinístico se os dados estiverem vazios
    // Mas o ideal é que o componente pai nem chame este renderer se houver imagem.
    // Aqui, apenas garantimos que se não houver dados de texto e nem imagem externa passada (que não existe no Props),
    // mostramos o erro amigável.
    if (!data || (Object.keys(data).length <= 2 && !data.content && !data.headline && !data.quote && !data.body)) {
     return (
       <div className={cn("flex flex-col items-center justify-center p-8 text-white/20", className)}>
         <AlertCircle className="size-12 mb-4" />
         <p className="text-sm font-bold uppercase tracking-widest text-center">Imagem gerada, mas não foi possível carregar o preview. Tente novamente.</p>
         <p className="text-[10px] mt-2 opacity-50">Se o problema persistir, verifique sua conexão ou limpe o cache do navegador.</p>
       </div>
     );
   }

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

  if (isWhatsApp) {
    return (
      <div className={cn("w-full h-full bg-[#0B141B] flex items-center justify-center p-8", className)}>
        <div className={cn("w-full bg-[#0B141B] flex flex-col font-sans relative shadow-2xl rounded-[3rem] border border-white/5 overflow-hidden", aspectRatioClass)}>
          <div className="bg-[#121B22] px-6 py-8 flex items-center gap-4">
            <div className="size-12 rounded-full bg-slate-700" />
            <div className="flex-1">
              <div className="text-white font-bold text-lg">{data.name}</div>
              <div className="text-emerald-500 text-sm font-medium">online</div>
            </div>
          </div>
          <div className="flex-1 p-6 space-y-4 bg-[#0B141B]">
             <div className="bg-[#005C4B] text-white p-4 rounded-2xl rounded-tr-none self-end max-w-[85%] ml-auto shadow-sm">
               <p className="text-sm leading-relaxed">{data.quote || data.content}</p>
               <div className="text-[10px] text-white/50 text-right mt-1">14:20 ✓✓</div>
             </div>
             <div className="bg-[#202C33] text-white p-4 rounded-2xl rounded-tl-none self-start max-w-[85%] shadow-sm">
               <p className="text-sm leading-relaxed font-bold text-emerald-400">{data.highlight}</p>
               <p className="text-sm leading-relaxed mt-2">{data.body}</p>
               <div className="text-[10px] text-white/50 mt-1">14:21</div>
             </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("w-full h-full bg-white flex items-center justify-center", className)}>
      <div className={cn(
        "w-full bg-white text-[#0F172A] flex flex-col font-sans relative",
        aspectRatioClass
      )} style={{ 
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        letterSpacing: "-0.01em"
      }}>
        
        {/* Header: avatar + nome + handle */}
        <div className="flex items-center gap-3 px-10 pt-10 pb-4">
          <div className="size-12 rounded-full bg-[#0F172A] flex items-center justify-center overflow-hidden flex-shrink-0 shadow-sm">
            {data.avatar_url ? (
              <img src={data.avatar_url} alt={data.name} className="size-full object-cover" />
            ) : (
              <span className="text-white font-bold text-xl lowercase">{initial}</span>
            )}
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-[#0F172A] text-[20px] leading-tight tracking-tight">
                {data.name || "Infinda Digital"}
              </span>
              <div className="relative flex items-center justify-center">
               <CheckCircle2 className="size-[16px] text-[#0095F6] fill-[#0095F6]" strokeWidth={1} />
              </div>
            </div>
            <span className="text-slate-500 text-[15px] leading-tight mt-0">
              {data.handle || "@infindadigital"} · 2h
            </span>
          </div>
        </div>
        
        {/* Conteúdo principal */}
        <div className="flex-1 flex flex-col px-10 gap-6 justify-center -mt-4">
          {headline && (
            <h2 className="font-extrabold text-[#0F172A] text-[34px] leading-[1.05] uppercase tracking-tight max-w-[95%]">
              {headline}
            </h2>
          )}
          
          {quote && (
            <div className="space-y-3">
              <p className="text-[#0F172A] text-[26px] leading-[1.3] font-normal italic opacity-95">
                "{quote.replace(/^["']|["']$/g, '')}"
              </p>
              <p className="text-[26px] font-black tracking-wide">
                — <span className="text-red-600">{highlight || "ERRADO."}</span>
              </p>
            </div>
          )}
          
          {body && (
            <p className="text-[#0F172A] text-[26px] leading-[1.35] font-normal opacity-95 whitespace-pre-wrap max-w-[98%]">
              {body}
            </p>
          )}
          
          {!headline && !quote && !body && data.content && (
            <p className="text-[#0F172A] text-[24px] leading-relaxed whitespace-pre-wrap">
              {data.content}
            </p>
          )}
        </div>
        
        {/* Footer: stats nativos */}
        <div className="px-10 pb-12 pt-6 mt-auto">
          <div className="border-t border-slate-100 pt-6">
            <div className="flex items-center gap-2 text-slate-500 text-[15px]">
              <span className="font-semibold text-slate-800">{likes.toLocaleString('pt-BR')}</span>
              <span>curtidas</span>
              <span className="mx-1 opacity-30">•</span>
              <span className="font-semibold text-slate-800">{comments}</span>
              <span>comentários</span>
              <span className="mx-1 opacity-30">•</span>
              <span className="font-semibold text-slate-800">{shares}</span>
              <span>compart.</span>
            </div>
            <p className="text-slate-900 text-[15px] font-medium mt-3">
              Curtido por <span className="font-bold">{likedBy}</span> e <span className="font-bold">outros</span>
            </p>
            {data.prompt_hash && (
              <div className="flex justify-end mt-2 opacity-30">
                <span className="font-mono text-[8px] tracking-widest text-slate-400">ID: {data.prompt_hash}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
