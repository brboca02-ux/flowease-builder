import { useState, useEffect } from "react";
import { useContentProfile, useUpsertContentProfile } from "@/lib/agenda-api";
import { calculateCompleteness, CRITICAL_FIELDS } from "@/lib/profile-utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, AlertCircle, Sparkles, ShieldCheck, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

const FIELD_LABELS: Record<string, string> = {
  company_name: "Nome do Negócio",
  niche: "Nicho de Mercado",
  core_offer: "Oferta Principal",
  short_description: "Descrição Curta",
  site_url: "Link do Site",
  primary_cta: "Chamada de Ação (CTA)",
  communication_tone: "Tom de Comunicação",
};

const FIELD_META: Record<string, { icon?: React.ReactNode }> = {
  company_name: { icon: <ShieldCheck className="size-3" /> },
  niche: { icon: <Sparkles className="size-3" /> },
};

export function ProfileConfirmationOverlay() {
  const { data: profile, isLoading } = useContentProfile();
  const updateProfile = useUpsertContentProfile();
  const [confirming, setConfirming] = useState(false);

  if (isLoading || !profile) return null;

  const { unconfirmedFields, isAdapted } = calculateCompleteness(profile);

  // Only show if there are unconfirmed critical fields and we aren't yet "adapted"
  if (isAdapted || unconfirmedFields.length === 0) return null;

  async function handleConfirm() {
    if (!profile) return;
    setConfirming(true);
    try {
      const now = new Date().toISOString();
      const nextConfirmedFields = Array.from(new Set([...(profile.confirmed_fields || []), ...CRITICAL_FIELDS]));
      
      // Only confirm fields that actually have values
      const actuallyConfirmed = nextConfirmedFields.filter(f => !!profile[f as keyof typeof profile]);
      
      const isNowAdapted = CRITICAL_FIELDS.every(f => actuallyConfirmed.includes(f));

      await updateProfile.mutateAsync({
        confirmed_fields: actuallyConfirmed,
        is_adapted: isNowAdapted,
        adapted_at: isNowAdapted ? now : profile.adapted_at,
        profile_status: isNowAdapted ? 'active' : 'pending_review'
      });

      toast.success("Perfil confirmado!", {
        description: isNowAdapted 
          ? "Sua conta agora está totalmente adaptada ao seu negócio."
          : "Algumas informações foram confirmadas com sucesso."
      });
    } catch (e) {
      toast.error("Erro ao confirmar perfil");
    } finally {
      setConfirming(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-8"
    >
      <Card className="border-emerald-500/30 bg-emerald-500/5 shadow-lg shadow-emerald-500/5 overflow-hidden">
        <div className="h-1 w-full bg-emerald-500" />
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="rounded-full bg-emerald-500/20 p-1.5">
              <ShieldCheck className="size-5 text-emerald-600" />
            </div>
            <div>
              <CardTitle className="text-lg font-bold">Confirmação de Perfil</CardTitle>
              <CardDescription>
                Verificamos que novos dados foram capturados. Confirme se eles representam fielmente seu negócio.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CRITICAL_FIELDS.map((f) => {
              const val = profile[f as keyof typeof profile];
              if (!val) return null;
              const confirmed = (profile.confirmed_fields || []).includes(f);

              return (
                <div 
                  key={f} 
                  className={cn(
                    "group rounded-xl border p-3 transition-all",
                    confirmed ? "bg-emerald-50/50 border-emerald-100" : "bg-white border-amber-200 shadow-sm"
                  )}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {FIELD_LABELS[f] || f}
                    </span>
                    {confirmed ? (
                      <CheckCircle2 className="size-3 text-emerald-500" />
                    ) : (
                      <Badge variant="outline" className="h-4 px-1.5 text-[8px] bg-amber-50 text-amber-600 border-amber-200">Revisar</Badge>
                    )}
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold line-clamp-2 text-foreground">
                      {String(val)}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary" className="h-4 px-1.5 text-[7px] uppercase font-bold tracking-tighter opacity-70">
                        Fonte: {profile.profile_source || "inferred"}
                      </Badge>
                      <Badge variant="outline" className="h-4 px-1.5 text-[7px] uppercase font-bold tracking-tighter border-emerald-200 text-emerald-700 bg-emerald-50/30">
                        Confiança: Alta
                      </Badge>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 border-t pt-4 border-emerald-100">
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-700 font-bold text-sm">
                <Sparkles className="size-4" />
                A ferramenta ficará mais precisa
              </div>
              <p className="text-xs text-muted-foreground">
                Ao confirmar, todos os módulos (Acelera IA, Agendamentos, Análises) usarão esse contexto como fonte primária.
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button 
                onClick={handleConfirm} 
                disabled={confirming}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-2 px-6"
              >
                Confirmar Tudo <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(" ");
}