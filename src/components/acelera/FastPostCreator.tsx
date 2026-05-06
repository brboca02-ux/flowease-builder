 import { useState } from "react";
 import { Type, MessageSquare, MousePointer2, Target, Sparkles, RefreshCw, Save, Image as ImageIcon, Wand2, User } from "lucide-react";
 import { Input } from "@/components/ui/input";
 import { Label } from "@/components/ui/label";
 import { Textarea } from "@/components/ui/textarea";
 import { Button } from "@/components/ui/button";
 import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
 import { OBJECTIVES, type Objective, generateVariations } from "@/lib/objective-engine";
 import { TwitterPostPreview } from "./TwitterPostPreview";
 import { cn } from "@/lib/utils";
 import { toast } from "sonner";
 
 interface FastPostCreatorProps {
   onGenerateImage: (prompt: string) => void;
   onGenerateFull: (data: any) => void;
   onSaveDraft: (data: any) => void;
   initialData?: {
     headline: string;
     body: string;
     cta: string;
     objective: Objective;
   };
 }
 
 export function FastPostCreator({ onGenerateImage, onGenerateFull, onSaveDraft, initialData }: FastPostCreatorProps) {
   const [headline, setHeadline] = useState(initialData?.headline || "");
   const [body, setBody] = useState(initialData?.body || "");
   const [cta, setCta] = useState(initialData?.cta || "Saiba Mais");
   const [objective, setObjective] = useState<Objective>(initialData?.objective || "authority");
   const [variations, setVariations] = useState<{ hook: string; body: string; cta: string }[] | null>(null);
 
   const handleGenerateVariations = () => {
     const vars = generateVariations(objective, body);
     setVariations(vars);
     toast.success("3 variações estratégicas geradas!");
   };
 
   const applyVariation = (v: { hook: string; body: string; cta: string }) => {
     setBody(`${v.hook}\n\n${v.body}`);
     setCta(v.cta);
     setVariations(null);
     toast.success("Variação aplicada!");
   };
 
    const data = { headline, body, cta, objective };
  
    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {/* Live Preview Section */}
        <div className="rounded-2xl border border-white/5 bg-black/40 p-6 flex flex-col items-center justify-center gap-4">
          <div className="w-full flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Visualização em Tempo Real (Modelo Twitter)</span>
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-[9px] font-bold text-blue-400">
              <User className="size-2.5" /> Founder Native
            </div>
          </div>
          
          <TwitterPostPreview 
            name="Founder" 
            handle="@founder_real" 
            content={body || "O que você está pensando agora? Digite no campo abaixo..."}
            className="w-full max-w-md shadow-2xl border-white/10"
          />
        </div>

        <div className="grid gap-4">
         {/* Headline */}
         <div className="space-y-2">
           <Label className="text-[10px] uppercase font-bold text-white/40 flex items-center gap-1.5">
             <Type className="size-3 text-amber-400" /> Título do Post
           </Label>
           <Input 
             value={headline}
             onChange={(e) => setHeadline(e.target.value)}
             placeholder="Ex: Como escalar sua operação sem perder o controle"
             className="bg-white/5 border-white/10 text-sm focus:border-amber-500/50 transition-all h-11"
           />
         </div>
 
         {/* Body */}
         <div className="space-y-2">
           <div className="flex items-center justify-between">
             <Label className="text-[10px] uppercase font-bold text-white/40 flex items-center gap-1.5">
               <MessageSquare className="size-3 text-sky-400" /> Corpo do Texto
             </Label>
             <button 
               onClick={handleGenerateVariations}
               className="flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[9px] font-bold text-amber-400 hover:bg-amber-500/20 transition-all border border-amber-500/20"
             >
               <Sparkles className="size-3" /> 
               Variar 3x (Native)
             </button>
           </div>
           <Textarea 
             value={body}
             onChange={(e) => setBody(e.target.value)}
             placeholder="Descreva o conteúdo principal do seu post..."
             className="bg-white/5 border-white/10 text-sm focus:border-amber-500/50 transition-all min-h-[120px] resize-none"
           />
         </div>
 
         {/* CTA */}
         <div className="space-y-2">
           <Label className="text-[10px] uppercase font-bold text-white/40 flex items-center gap-1.5">
             <MousePointer2 className="size-3 text-emerald-400" /> CTA (Chamada para Ação)
           </Label>
           <Input 
             value={cta}
             onChange={(e) => setCta(e.target.value)}
             placeholder="Ex: Clique no link da Bio"
             className="bg-white/5 border-white/10 text-sm focus:border-amber-500/50 transition-all h-11"
           />
         </div>
 
         {/* Objective */}
         <div className="space-y-2">
           <Label className="text-[10px] uppercase font-bold text-white/40 flex items-center gap-1.5">
             <Target className="size-3 text-violet-400" /> Objetivo Estratégico
           </Label>
            <Select value={objective} onValueChange={(val: Objective) => setObjective(val)}>
              <SelectTrigger className="bg-white/5 border-white/10 text-sm h-11 focus:ring-amber-500/50">
                <SelectValue placeholder="Selecione o objetivo..." />
              </SelectTrigger>
              <SelectContent className="bg-slate-900 border-white/10 text-white">
                {Object.values(OBJECTIVES).map((obj) => (
                  <SelectItem key={obj.id} value={obj.id} className="text-sm hover:bg-white/10">
                    <span className="flex items-center gap-2">
                      <span>{obj.emoji}</span>
                      <span>{obj.label}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
         </div>
       </div>
 
       {/* Variations Preview (Print 1 logic adapted) */}
       {variations && (
         <div className="space-y-3 p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 animate-in fade-in zoom-in-95">
           <div className="flex items-center justify-between">
             <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">Sugestões Estratégicas</span>
             <button onClick={() => setVariations(null)} className="text-[10px] text-white/40 hover:text-white">Ocultar</button>
           </div>
           <div className="grid gap-3">
             {variations.map((v, i) => (
               <button
                 key={i}
                 onClick={() => applyVariation(v)}
                 className="text-left group transition-all active:scale-[0.98] relative"
               >
                 <div className="absolute top-2 right-2 z-20 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[8px] font-bold uppercase">Aplicar</span>
                 </div>
                 {objective === 'founder_native' ? (
                   <TwitterPostPreview 
                     name="Founder" 
                     handle="@founder_real" 
                     content={`${v.hook}\n\n${v.body}`}
                     className="border-white/10 group-hover:border-amber-500/40 transition-colors py-3 pointer-events-none"
                   />
                 ) : (
                   <div className="p-3 rounded-xl bg-white/5 border border-white/10 group-hover:border-amber-500/40 transition-all pointer-events-none">
                     <div className="text-[9px] text-amber-200 font-bold mb-1 uppercase tracking-wider">{v.hook}</div>
                     <div className="text-[11px] text-white/70 line-clamp-3 leading-relaxed">{v.body}</div>
                   </div>
                 )}
               </button>
             ))}
           </div>
         </div>
       )}
 
       {/* Main Actions */}
       <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
         <Button 
           variant="outline"
           onClick={() => onGenerateImage(headline)}
           className="h-14 rounded-2xl border-white/10 bg-white/5 text-xs font-bold uppercase tracking-wider hover:bg-white/10 transition-all"
         >
           <ImageIcon className="mr-2 size-4 text-sky-400" />
           Gerar Imagem com IA
         </Button>
         
          <Button 
            onClick={() => onGenerateFull(data)}
            className="h-14 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 text-slate-950 text-xs font-bold uppercase tracking-wider shadow-[0_0_30px_-5px_rgba(212,175,55,0.4)] hover:shadow-[0_0_40px_-5px_rgba(212,175,55,0.6)] hover:scale-[1.02] transition-all"
          >
            <Wand2 className="mr-2 size-4" />
            Gerar Post Completo
          </Button>
 
         <Button 
           variant="outline"
           onClick={() => onSaveDraft(data)}
           className="h-14 rounded-2xl border-white/10 bg-white/5 text-xs font-bold uppercase tracking-wider hover:bg-white/10 transition-all"
         >
           <Save className="mr-2 size-4 text-emerald-400" />
           Salvar Draft
         </Button>
       </div>
     </div>
   );
 }