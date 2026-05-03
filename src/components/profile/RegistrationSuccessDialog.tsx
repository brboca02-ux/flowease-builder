 import React from "react";
 import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogHeader,
   DialogTitle,
 } from "@/components/ui/dialog";
 import { Button } from "@/components/ui/button";
 import { Sparkles, TrendingUp, PlusCircle, Settings, ArrowRight, CheckCircle2 } from "lucide-react";
 import { useNavigate } from "@tanstack/react-router";
 import { motion } from "framer-motion";
 
 interface RegistrationSuccessDialogProps {
   open: boolean;
   onOpenChange: (open: boolean) => void;
   onAction?: () => void;
 }
 
 export function RegistrationSuccessDialog({ open, onOpenChange, onAction }: RegistrationSuccessDialogProps) {
   const navigate = useNavigate();
 
   const handleNavigation = (to: string, search?: any) => {
     onOpenChange(false);
     if (onAction) onAction();
     void navigate({ to: to as any, search: search });
   };
 
   return (
     <Dialog open={open} onOpenChange={onOpenChange}>
       <DialogContent className="sm:max-w-[460px] p-0 overflow-hidden border-none bg-slate-950 text-white">
         <div className="relative p-8">
           {/* Background Decoration */}
           <div className="absolute top-0 right-0 -mr-20 -mt-20 size-64 bg-primary/20 rounded-full blur-3xl" />
           <div className="absolute bottom-0 left-0 -ml-20 -mb-20 size-64 bg-violet-600/20 rounded-full blur-3xl" />
 
           <DialogHeader className="relative z-10 items-center text-center">
             <motion.div
               initial={{ scale: 0, rotate: -180 }}
               animate={{ scale: 1, rotate: 0 }}
               transition={{ type: "spring", stiffness: 260, damping: 20 }}
               className="size-16 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 mb-6"
             >
               <CheckCircle2 className="size-10 text-white" />
             </motion.div>
             <DialogTitle className="text-2xl font-black uppercase tracking-tight text-white">
               Cadastro concluído com sucesso!
             </DialogTitle>
             <DialogDescription className="text-slate-400 text-base mt-2">
               Sua conta agora está pronta para uso completo. O que deseja fazer agora?
             </DialogDescription>
           </DialogHeader>
 
           <div className="mt-8 space-y-3 relative z-10">
             <Button
               onClick={() => handleNavigation("/agenda/trends")}
               className="w-full h-14 justify-between bg-primary hover:bg-primary/90 text-white font-bold px-6 rounded-xl group transition-all"
             >
               <div className="flex items-center gap-3">
                 <TrendingUp className="size-5" />
                 <span>Ver meus sinais personalizados</span>
               </div>
               <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
             </Button>
 
             <Button
               variant="outline"
               onClick={() => handleNavigation("/agenda", { mode: "create" } as any)}
               className="w-full h-14 justify-between bg-white/5 border-white/10 hover:bg-white/10 text-white font-bold px-6 rounded-xl group transition-all"
             >
               <div className="flex items-center gap-3">
                 <PlusCircle className="size-5 text-amber-400" />
                 <span>Criar meu primeiro conteúdo</span>
               </div>
               <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
             </Button>
 
             <Button
               variant="ghost"
               onClick={() => handleNavigation("/agenda/ops", { tab: "setup" } as any)}
               className="w-full h-14 justify-between text-slate-400 hover:text-white hover:bg-white/5 font-bold px-6 rounded-xl group transition-all"
             >
               <div className="flex items-center gap-3">
                 <Settings className="size-5" />
                 <span>Revisar meu perfil</span>
               </div>
               <ArrowRight className="size-4 group-hover:translate-x-1 transition-transform" />
             </Button>
           </div>
         </div>
       </DialogContent>
     </Dialog>
   );
 }