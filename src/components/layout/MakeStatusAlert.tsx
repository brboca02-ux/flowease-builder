 import React from "react";
 import { Link } from "@tanstack/react-router";
 import { AlertCircle } from "lucide-react";
 import { useProfile } from "@/lib/agenda-api";
 import { Button } from "@/components/ui/button";
 
 export function MakeStatusAlert() {
   const { data: profile } = useProfile();
 
   if (!profile || profile.buffer_connected) return null;
 
   return (
     <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 flex items-center justify-between gap-4">
       <div className="flex items-center gap-2 overflow-hidden">
         <AlertCircle className="size-4 text-amber-600 shrink-0" />
         <p className="text-xs text-amber-800 font-medium truncate">
           Publicação automática desativada. Configure Make para publicar automaticamente.
         </p>
       </div>
       <Link to="/agenda/ops" search={{ tab: "make" }}>
         <Button variant="ghost" size="sm" className="h-7 text-[10px] uppercase font-bold text-amber-900 bg-amber-500/10 hover:bg-amber-500/20">
           Configurar
         </Button>
       </Link>
     </div>
   );
 }