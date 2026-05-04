import { useContentProfile } from "@/lib/agenda-api";
import { calculateCompleteness, CRITICAL_FIELDS } from "@/lib/profile-utils";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Circle, ArrowRight, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useState } from "react";

const MISSION_LABELS: Record<string, { fill: string; confirm: string }> = {
  company_name: { fill: "Definir nome do negócio", confirm: "Confirmar nome do negócio" },
  niche: { fill: "Definir nicho de mercado", confirm: "Confirmar nicho de mercado" },
  core_offer: { fill: "Definir oferta principal", confirm: "Confirmar oferta principal" },
  site_url: { fill: "Adicionar seu site", confirm: "Confirmar link do site" },
  primary_cta: { fill: "Revisar chamada de ação (CTA)", confirm: "Confirmar CTA" },
  communication_tone: { fill: "Confirmar tom de voz", confirm: "Validar tom de voz" },
  services_list: { fill: "Adicionar serviços", confirm: "Confirmar lista de serviços" },
  monitored_keywords: { fill: "Adicionar palavras-chave", confirm: "Confirmar palavras-chave" },
  target_audience: { fill: "Mapear público-alvo", confirm: "Confirmar público-alvo" },
   short_description: { fill: "Criar biografia/descrição", confirm: "Validar biografia" },
   brand_palette: { fill: "Definir paleta da marca", confirm: "Revisar paleta da marca" },
 };

export function ProfileProgressCard({ 
  className, 
  compact = false 
}: { 
  className?: string;
  compact?: boolean;
}) {
  const { data: profile, isLoading } = useContentProfile();
  const [dismissed, setDismissed] = useState(false);

  if (isLoading || !profile || dismissed) return null;

  const { completeness, pendingFields } = calculateCompleteness(profile);
  
  // Somente desaparece ou reduz se estiver muito alto (> 90%)
  if (completeness >= 90) return null;

  const confirmedFields = profile.confirmed_fields || [];
  
   const allFields = [...CRITICAL_FIELDS, "brand_palette"];
   const missions = allFields.map(field => {
     const value = profile[field as keyof typeof profile];
     const isFilled = field === "brand_palette" 
       ? !!(value as any)?.primary 
       : value && String(value).trim().length > 0;
     const isConfirmed = confirmedFields.includes(field);
     const isCritical = CRITICAL_FIELDS.includes(field);
     
     return {
       id: field,
       label: isConfirmed 
         ? MISSION_LABELS[field]?.confirm || field 
         : isFilled 
           ? MISSION_LABELS[field]?.confirm || field 
           : MISSION_LABELS[field]?.fill || field,
       done: isConfirmed,
       partiallyDone: isFilled && !isConfirmed,
       critical: isCritical
     };
   }).sort((a, b) => (a.done === b.done ? 0 : a.done ? 1 : -1)).slice(0, compact ? 2 : 5);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("w-full", className)}
    >
      <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-card to-primary/5 shadow-md">
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="rounded-full bg-primary/10 p-1">
                    <Sparkles className="size-3.5 text-primary" />
                  </div>
                  <h3 className="text-sm font-bold tracking-tight">Seu perfil está {completeness}% pronto</h3>
                </div>
                <p className="text-xs text-muted-foreground">
                  Complete as mini-missões para melhorar a precisão da IA.
                </p>
              </div>

              <div className="space-y-3">
                <Progress value={completeness} className="h-1.5" />
                
                {!compact && (
                  <div className="grid gap-2 pt-1">
                    {missions.map((m) => (
                      <div key={m.id} className="flex items-center gap-2 text-[11px]">
                        {m.done ? (
                          <CheckCircle2 className="size-3.5 text-emerald-500 shrink-0" />
                        ) : m.partiallyDone ? (
                          <CheckCircle2 className="size-3.5 text-amber-400 shrink-0 opacity-50" />
                        ) : (
                          <Circle className="size-3.5 text-muted-foreground/30 shrink-0" />
                        )}
                       <Link 
                         to="/agenda/ops" 
                         search={{ tab: "setup" }} 
                         hash={m.id === "brand_palette" ? "brand-identity" : undefined}
                         className={cn(
                           "line-clamp-1 hover:underline cursor-pointer decoration-primary/30",
                           m.done ? "text-muted-foreground/60 line-through" : m.partiallyDone ? "text-foreground font-medium italic" : "font-medium text-foreground"
                         )}
                       >
                         {m.label}
                       </Link>
                        {m.partiallyDone && (
                          <Badge variant="outline" className="h-4 px-1 text-[8px] uppercase tracking-tighter border-amber-200 text-amber-600 bg-amber-50">Confirmar</Badge>
                        )}
                        {!m.done && !m.partiallyDone && m.critical && (
                          <Badge variant="outline" className="h-4 px-1 text-[8px] uppercase tracking-tighter border-primary/20 text-primary bg-primary/5">Pendente</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-2">
                <Button asChild size="sm" className="h-8 gap-1.5 text-[11px] font-bold shadow-sm">
                  <Link to="/agenda/ops" search={{ tab: "setup" }}>
                    Completar Perfil <ArrowRight className="size-3" />
                  </Link>
                </Button>
                <button 
                  onClick={() => setDismissed(true)}
                  className="text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  Continuar assim
                </button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}