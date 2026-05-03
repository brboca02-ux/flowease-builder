 import { cn } from '@/lib/utils';
 
 interface AccessControlProps {
   className?: string;
 }
 
 export function AccessControl({ 
   children, 
   minLevel = 'authenticated_validated', 
   fallback,
   mode = 'disable',
   message,
   className
 }: AccessControlProps) {
 import React from 'react';
 import { useAuth, type AccessLevel } from '@/lib/auth';
 import { Button } from '@/components/ui/button';
 import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
 import { toast } from 'sonner';
 import { useNavigate } from '@tanstack/react-router';
 import { Sparkles, Lock } from 'lucide-react';
 
 interface AccessControlProps {
   children: React.ReactNode;
   minLevel?: AccessLevel;
   fallback?: React.ReactNode;
   mode?: 'hide' | 'disable' | 'redirect';
   message?: string;
 }
 
 export function AccessControl({ 
   children, 
   minLevel = 'authenticated_validated', 
   fallback,
   mode = 'disable',
   message
 }: AccessControlProps) {
   const { accessLevel, isAnonymous } = useAuth();
   const navigate = useNavigate();
 
   const levels: AccessLevel[] = ['guest_readonly', 'authenticated_incomplete', 'authenticated_validated'];
   const currentLevelIdx = levels.indexOf(accessLevel);
   const minLevelIdx = levels.indexOf(minLevel);
   
   const hasAccess = currentLevelIdx >= minLevelIdx;
 
   if (hasAccess) return <>{children}</>;
 
   if (mode === 'hide') return fallback || null;
 
   if (mode === 'redirect') {
     const target = accessLevel === 'guest_readonly' ? '/login' : '/agenda/ops?tab=setup';
     navigate({ to: target as any });
     return null;
   }
 
   // Mode: disable (default)
   const defaultMessage = accessLevel === 'guest_readonly' 
     ? "Modo visitante: Entre ou crie uma conta para liberar esta função."
     : "Cadastro incompleto: Finalize seu perfil para liberar acesso total.";
 
   const displayMessage = message || defaultMessage;
 
   const handleBlockedClick = (e: React.MouseEvent) => {
     e.preventDefault();
     e.stopPropagation();
     toast.info(displayMessage, {
       action: {
         label: accessLevel === 'guest_readonly' ? "Entrar" : "Completar",
         onClick: () => {
           const target = accessLevel === 'guest_readonly' ? '/login' : '/agenda/ops?tab=setup';
           navigate({ to: target as any });
         }
       }
     });
   };
 
   return (
     <TooltipProvider>
       <Tooltip>
         <TooltipTrigger asChild>
           <div onClickCapture={handleBlockedClick} className={cn("cursor-not-allowed opacity-60 grayscale-[0.5]", className)}>
             <div className="pointer-events-none">
               {children}
             </div>
           </div>
         </TooltipTrigger>
         <TooltipContent side="top" className="max-w-[200px] text-center">
           <p className="flex items-center gap-1.5 text-xs">
             <Lock className="size-3 text-amber-500" />
             {displayMessage}
           </p>
         </TooltipContent>
       </Tooltip>
     </TooltipProvider>
   );
 }