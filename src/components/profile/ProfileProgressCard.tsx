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

const MISSION_LABELS: Record<string, string> = {
  company_name: "Definir nome do negócio",
  niche: "Definir nicho de mercado",
  core_offer: "Definir oferta principal",
  site_url: "Adicionar seu site",
  primary_cta: "Revisar chamada de ação (CTA)",
  communication_tone: "Confirmar tom de voz",
  target_audience: "Mapear público-alvo",
  short_description: "Criar biografia/descrição",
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

  const missions = CRITICAL_FIELDS.map(field => ({
    id: field,
    label: MISSION_LABELS[field] || field,
    done: !!profile[field as keyof typeof profile],
    critical: true
  })).sort((a, b) => (a.done === b.done ? 0 : a.done ? 1 : -1)).slice(0, compact ? 2 : 5);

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
                        ) : (
                          <Circle className="size-3.5 text-muted-foreground/30 shrink-0" />
                        )}
                        <span className={cn(
                          "line-clamp-1",
                          m.done ? "text-muted-foreground/60 line-through" : "font-medium text-foreground"
                        )}>
                          {m.label}
                        </span>
                        {!m.done && m.critical && (
                          <Badge variant="outline" className="h-4 px-1 text-[8px] uppercase tracking-tighter border-amber-200 text-amber-600 bg-amber-50">Crítico</Badge>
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