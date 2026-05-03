 import React, { useEffect, useState } from 'react';
 import { useAuth } from '@/lib/auth';
 import { getPendingIntent, clearPendingIntent, type UserIntent } from '@/lib/intent-tracking';
 import { toast } from 'sonner';
 import { Button } from '@/components/ui/button';
 import { Sparkles, RefreshCw, X } from 'lucide-react';
 import { useNavigate } from '@tanstack/react-router';
 
 export function IntentResumption() {
   const { accessLevel, authStatus } = useAuth();
   const [pendingIntent, setPendingIntent] = useState<UserIntent | null>(null);
   const navigate = useNavigate();
 
   useEffect(() => {
     if (authStatus === 'loading') return;
 
     const intent = getPendingIntent();
     if (!intent) return;
 
     // Check if current user meets requirements
     const isAuthOk = !intent.requires_auth || accessLevel !== 'guest_readonly';
     const isProfileOk = !intent.requires_validated_profile || accessLevel === 'authenticated_validated';
 
     if (isAuthOk && isProfileOk) {
       setPendingIntent(intent);
       
       // Inform the user
       toast("Ação pendente recuperada", {
         description: "Deseja continuar de onde parou?",
         duration: 10000,
         action: {
           label: "Continuar",
           onClick: () => handleResume(intent)
         },
         cancel: {
           label: "Agora não",
           onClick: () => clearPendingIntent()
         }
       });
     }
   }, [accessLevel, authStatus]);
 
   const handleResume = (intent: UserIntent) => {
     clearPendingIntent();
     setPendingIntent(null);
 
     // Logic for resumption based on type
     switch (intent.type) {
       case 'generate_ia_post':
         // Determine best route
         if (intent.origin_route.includes('acelera-ia')) {
            void navigate({ 
              to: '/agenda/acelera-ia' as any, 
              search: { 
                intent: 'generate_ia_post', 
                payload: encodeURIComponent(JSON.stringify(intent.payload)) 
              } as any 
            });
         } else {
            void navigate({ to: '/agenda' as any, search: { mode: 'create', ...intent.payload } as any });
         }
         break;
       case 'generate_week_strategic':
         void navigate({ to: '/agenda' as any, search: { mode: 'generate_week' } as any });
         break;
       case 'create_workflow':
         void navigate({ to: '/fluxos' as any, search: { mode: 'new' } as any });
         break;
       default:
         // Just go back to the origin
         void navigate({ to: intent.origin_route as any });
     }
   };
 
   return null; // This is a logic-only component that uses toasts
 }