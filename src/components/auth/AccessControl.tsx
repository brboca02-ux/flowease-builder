 import React from 'react';
 import { useAuth, type AccessLevel, type UserIntent } from '@/lib/auth';
 import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
 import { toast } from 'sonner';
 import { useNavigate } from '@tanstack/react-router';
 import { Lock } from 'lucide-react';
 import { cn, isSafePath } from '@/lib/utils';
 import { saveUserIntent, type BlockedActionType } from '@/lib/intent-tracking';
 
 interface AccessControlProps {
   children: React.ReactNode;
   minLevel?: AccessLevel;
   fallback?: React.ReactNode;
   mode?: 'hide' | 'disable' | 'redirect';
    message?: string;
    className?: string;
    intentType?: BlockedActionType;
    intentPayload?: any;
 }
 
 export function AccessControl({ 
   children, 
   minLevel = 'authenticated_validated', 
   fallback,
   mode = 'disable',
    message,
    className,
    intentType,
    intentPayload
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
 
      // Save intent if provided
      if (intentType) {
        const currentPath = window.location.pathname + window.location.search + window.location.hash;
        saveUserIntent({
          type: intentType,
          payload: intentPayload || {},
          origin_route: currentPath,
          requires_auth: accessLevel === 'guest_readonly',
          requires_validated_profile: accessLevel !== 'authenticated_validated'
        });
      }
 
      toast.info(displayMessage, {
        action: {
          label: accessLevel === 'guest_readonly' ? "Entrar" : "Completar",
          onClick: () => {
            const target = accessLevel === 'guest_readonly' ? '/login' : '/agenda/ops?tab=setup';
            const currentPath = window.location.pathname + window.location.search + window.location.hash;
            const safeRedirect = isSafePath(currentPath) ? currentPath : '/';
            
            void navigate({ 
              to: target as any, 
              search: (prev: any) => ({ ...prev, redirect: safeRedirect }) 
            });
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