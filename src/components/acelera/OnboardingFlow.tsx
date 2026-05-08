 import { useState } from "react";
 import { motion, AnimatePresence } from "framer-motion";
 import { 
   Rocket, ArrowRight, User, Target, Sparkles, CheckCircle, 
   ShieldCheck, Save, History, FileEdit, AlertTriangle, Globe, X
 } from "lucide-react";
 import { Button } from "@/components/ui/button";
 import { Input } from "@/components/ui/input";
 import { Label } from "@/components/ui/label";
 import { Card } from "@/components/ui/card";
 import { cn } from "@/lib/utils";
 import { OBJECTIVES, type Objective } from "@/lib/objective-engine";
 import { toast } from "sonner";
 import { supabase } from "@/integrations/supabase/client";
 import { useAuth } from "@/lib/auth";
 
 interface OnboardingFlowProps {
   onComplete: (data?: any) => void;
   onSkip: () => void;
 }
 
 export function OnboardingFlow({ onComplete, onSkip }: OnboardingFlowProps) {
   const { user } = useAuth();
   const [step, setStep] = useState<"welcome" | "collect" | "suggest">("welcome");
   const [niche, setNiche] = useState("");
   const [audience, setAudience] = useState("");
   const [objective, setObjective] = useState<Objective | null>(null);
 
   const objectives = [
     { id: "authority", label: "Autoridade", icon: ShieldCheck, color: "text-amber-400" },
     { id: "sales", label: "Venda", icon: Save, color: "text-emerald-400" },
     { id: "social_proof", label: "Prova Social", icon: History, color: "text-sky-400" },
     { id: "education", label: "Educativo", icon: FileEdit, color: "text-violet-400" },
     { id: "polemic", label: "Polêmica", icon: AlertTriangle, color: "text-rose-400" },
     { id: "lifestyle", label: "Lifestyle", icon: Globe, color: "text-indigo-400" },
   ];
 
   const handleNext = () => {
     if (step === "welcome") setStep("collect");
     else if (step === "collect") {
       if (!niche || !audience || !objective) {
         toast.error("Preencha todos os campos para continuar.");
         return;
       }
       setStep("suggest");
     }
   };
 
   const handleGenerateFirstPost = async () => {
     if (user) {
       try {
         // Persistência do onboarding no Supabase conforme regra crítica
         await (supabase as any)
           .from('profiles')
           .update({ 
             has_completed_onboarding: true,
             onboarding_data: {
               niche,
               audience,
               objective,
               completed_at: new Date().toISOString()
             }
           })
           .eq('user_id', user.id);
       } catch (err) {
         console.error("Erro ao salvar status de onboarding:", err);
       }
     }
     const data = {
       niche,
       audience,
       objective,
       isFirstPost: true,
       forceSimpleMode: true // Onboarding sempre gera em modo simples
     };
     onComplete(data);
   };
 
   const handleInternalSkip = async () => {
     if (user) {
       try {
         await supabase
           .from('profiles')
           .update({ has_completed_onboarding: true })
           .eq('user_id', user.id);
       } catch (err) {
         console.error("Erro ao salvar status de onboarding:", err);
       }
     }
     onSkip();
   };

   return (
     <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/90 backdrop-blur-xl p-4 overflow-y-auto">
       <div className="w-full max-w-2xl bg-slate-900 border border-white/10 rounded-[2.5rem] shadow-2xl overflow-hidden relative">
         <button
           onClick={handleInternalSkip}
           className="absolute top-6 right-6 p-2 rounded-full bg-white/5 text-white/40 hover:text-white hover:bg-white/10 transition-all z-10"
         >
           <X className="size-5" />
         </button>
 
         <div className="p-8 md:p-12">
           <AnimatePresence mode="wait">
             {step === "welcome" && (
               <motion.div 
                 key="welcome"
                 initial={{ opacity: 0, y: 20 }}
                 animate={{ opacity: 1, y: 0 }}
                 exit={{ opacity: 0, y: -20 }}
                 className="text-center space-y-8 py-10"
               >
                 <div className="mx-auto w-24 h-24 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                   <Rocket className="size-10 text-amber-500 animate-bounce" />
                 </div>
                 <div className="space-y-4">
                   <h1 className="text-4xl md:text-5xl font-black text-white leading-tight uppercase tracking-tight">
                     Vamos criar seu primeiro post em <span className="text-amber-500">2 minutos</span>
                   </h1>
                   <p className="text-white/60 text-lg md:text-xl font-medium max-w-md mx-auto">
                     Configure seu perfil rapidamente e deixe a IA cuidar da estratégia.
                   </p>
                 </div>
                 <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                   <Button 
                     onClick={handleNext}
                     className="w-full sm:w-auto h-16 px-10 rounded-2xl bg-amber-500 text-slate-950 font-black uppercase tracking-widest text-base shadow-xl shadow-amber-500/20 hover:scale-105 transition-all"
                   >
                     Começar agora
                     <ArrowRight className="ml-2 size-5" />
                   </Button>
                   <Button
                     variant="ghost"
                     onClick={handleInternalSkip}
                     className="w-full sm:w-auto h-16 px-10 rounded-2xl text-white/40 hover:text-white font-bold uppercase tracking-widest"
                   >
                     Pular por enquanto
                   </Button>
                 </div>
               </motion.div>
             )}
 
             {step === "collect" && (
               <motion.div 
                 key="collect"
                 initial={{ opacity: 0, x: 20 }}
                 animate={{ opacity: 1, x: 0 }}
                 exit={{ opacity: 0, x: -20 }}
                 className="space-y-8"
               >
                 <div className="space-y-2">
                   <h2 className="text-2xl font-black text-white uppercase tracking-tight">Personalize sua Experiência</h2>
                   <p className="text-white/40 font-medium">Conte-nos sobre seu negócio para sugestões precisas.</p>
                 </div>
 
                 <div className="grid gap-6">
                   <div className="space-y-3">
                     <Label className="text-[10px] uppercase font-black text-white/40 tracking-widest flex items-center gap-2">
                       <Globe className="size-3 text-sky-400" /> Nicho / Área de Atuação
                     </Label>
                     <Input 
                       value={niche}
                       onChange={(e) => setNiche(e.target.value)}
                       placeholder="Ex: Consultoria Financeira, Marketing Digital..."
                       className="h-14 bg-white/5 border-white/10 rounded-xl focus:border-amber-500/50 text-base"
                     />
                   </div>
 
                   <div className="space-y-3">
                     <Label className="text-[10px] uppercase font-black text-white/40 tracking-widest flex items-center gap-2">
                       <User className="size-3 text-violet-400" /> Público-Alvo
                     </Label>
                     <Input 
                       value={audience}
                       onChange={(e) => setAudience(e.target.value)}
                       placeholder="Ex: Empreendedores iniciantes, Gestores..."
                       className="h-14 bg-white/5 border-white/10 rounded-xl focus:border-amber-500/50 text-base"
                     />
                   </div>
 
                   <div className="space-y-3">
                     <Label className="text-[10px] uppercase font-black text-white/40 tracking-widest flex items-center gap-2">
                       <Target className="size-3 text-rose-400" /> Objetivo Principal
                     </Label>
                     <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                       {objectives.map((obj) => (
                         <button
                           key={obj.id}
                           onClick={() => setObjective(obj.id as Objective)}
                           className={cn(
                             "flex flex-col items-center justify-center p-4 rounded-xl border transition-all gap-2",
                             objective === obj.id 
                               ? "bg-amber-500/10 border-amber-500 text-amber-500" 
                               : "bg-white/5 border-white/5 text-white/40 hover:border-white/20 hover:bg-white/10"
                           )}
                         >
                           <obj.icon className={cn("size-6", objective === obj.id ? "text-amber-500" : obj.color)} />
                           <span className="text-[10px] font-black uppercase tracking-tight">{obj.label}</span>
                         </button>
                       ))}
                     </div>
                   </div>
                 </div>
 
                 <Button 
                   onClick={handleNext}
                   disabled={!niche || !audience || !objective}
                   className="w-full h-16 rounded-2xl bg-amber-500 text-slate-950 font-black uppercase tracking-widest shadow-xl shadow-amber-500/20 disabled:opacity-50"
                 >
                   Continuar
                   <ArrowRight className="ml-2 size-5" />
                 </Button>
               </motion.div>
             )}
 
             {step === "suggest" && (
               <motion.div 
                 key="suggest"
                 initial={{ opacity: 0, scale: 0.95 }}
                 animate={{ opacity: 1, scale: 1 }}
                 className="space-y-8"
               >
                 <div className="text-center space-y-3">
                   <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-500 text-[10px] font-black uppercase tracking-widest mb-2">
                     <Sparkles className="size-3" /> Sugestão de IA
                   </div>
                   <h2 className="text-3xl font-black text-white uppercase tracking-tight">Seu Primeiro Post Estratégico</h2>
                   <p className="text-white/40 font-medium">Preparamos um post de {objectives.find(o => o.id === objective)?.label} otimizado para {audience}.</p>
                 </div>
 
                 <Card className="p-6 bg-white/5 border-white/10 rounded-[2rem] space-y-6">
                   <div className="space-y-4">
                     <div className="flex items-center gap-4">
                       <div className="size-12 rounded-full bg-white/10 border border-white/10" />
                       <div>
                         <div className="h-4 w-32 bg-white/20 rounded-full mb-2" />
                         <div className="h-3 w-20 bg-white/10 rounded-full" />
                       </div>
                     </div>
                     <div className="space-y-2">
                       <div className="h-4 w-full bg-white/10 rounded-full" />
                       <div className="h-4 w-full bg-white/10 rounded-full" />
                       <div className="h-4 w-3/4 bg-white/10 rounded-full" />
                     </div>
                   </div>
                   
                   <div className="pt-4 border-t border-white/5 flex items-center justify-between">
                     <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest">Formato: Founder Native</span>
                     <CheckCircle className="size-5 text-emerald-500" />
                   </div>
                 </Card>
 
                 <div className="space-y-4">
                   <Button 
                     onClick={handleGenerateFirstPost}
                     className="w-full h-16 rounded-2xl bg-amber-500 text-slate-950 font-black uppercase tracking-widest shadow-xl shadow-amber-500/20"
                   >
                     Gerar meu primeiro post
                     <Rocket className="ml-2 size-5" />
                   </Button>
                   <p className="text-center text-[10px] text-white/20 font-bold uppercase tracking-widest">
                     Você poderá revisar e editar antes de publicar.
                   </p>
                 </div>
               </motion.div>
             )}
           </AnimatePresence>
         </div>
       </div>
     </div>
   );
 }