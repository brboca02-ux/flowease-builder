import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
 import { useAuth } from "@/lib/auth";
import { calculateCompleteness, CRITICAL_FIELDS } from "@/lib/profile-utils";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface ContentProfileRow {
  user_id: string;
  profile_completeness: number | null;
  pending_fields: string[] | null;
  profile_status: string | null;
  profile_source: string | null;
  site_url: string | null;
  company_name: string | null;
  is_adapted: boolean | null;
}

const FIELD_LABELS: Record<string, string> = {
  site_url: "URL do site",
  description: "Descrição",
  company_name: "Nome da empresa",
  niche: "Nicho",
  voice_tone: "Tom de voz",
  core_offer: "Oferta principal",
  brand_palette: "Paleta da marca",
  communication_tone: "Tom de comunicação",
  signature_phrases: "Frases de assinatura",
  main_goal: "Objetivo principal",
  short_description: "Descrição Curta",
  target_audience: "Público-alvo",
  primary_cta: "Chamada de Ação",
};

export function ProfileStatusCard({ onEdit }: { onEdit?: () => void }) {
  const { user, bootstrapStage } = useAuth();
  const [profile, setProfile] = useState<ContentProfileRow | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user) return;
      setLoading(true);
      const { data } = await supabase
        .from("user_content_profile")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!cancelled) {
        setProfile(data as any);
        setLoading(false);
      }
    }
    if (bootstrapStage === "ready") void load();
    return () => { cancelled = true; };
  }, [user, bootstrapStage]);

  if (loading || bootstrapStage !== "ready") {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando seu perfil...
        </CardContent>
      </Card>
    );
  }

  if (!profile) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 py-6 text-sm">
          <AlertCircle className="h-4 w-4 text-amber-500" />
          Perfil ainda não configurado.
        </CardContent>
      </Card>
    );
  }

  // Recalculate local state based on the same rules used in the rest of the app
  const { completeness, pendingFields, isAdapted } = calculateCompleteness(profile as any);
  const pending = pendingFields ?? [];
  // Consistency: use the same rule as accessLevel for "Complete" badge
  const isComplete = isAdapted && completeness >= 95;

  return (
    <Card className={cn(
      "overflow-hidden transition-all duration-300",
      isComplete ? "border-emerald-500/30 shadow-emerald-500/5" : "border-amber-500/30 shadow-amber-500/5"
    )}>
      <div className={cn("h-1.5 w-full", isComplete ? "bg-emerald-500" : "bg-amber-500")} />
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl font-black tracking-tight">
              {isComplete ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-500" />
              ) : (
                <AlertCircle className="h-6 w-6 text-amber-500 animate-pulse" />
              )}
              Status do Perfil
            </CardTitle>
            <CardDescription className="flex items-center flex-wrap gap-1 mt-1">
              <span className="font-medium text-foreground">{profile.company_name || "Meu Negócio"}</span>
              <span className="text-muted-foreground">·</span>
               {isAdapted ? (
                 <Badge variant="default" className="bg-emerald-500 text-white border-0">
                   Adaptado
                 </Badge>
               ) : (
                 <Badge variant="outline" className="border-amber-200 text-amber-600 bg-amber-50">
                   {profile.profile_source === 'bootstrap' ? 'Bootstrap' : 'Pendente'}
                 </Badge>
               )}
               {profile.profile_source && profile.profile_source !== 'bootstrap' && (
                 <Badge variant="secondary" className="text-[10px] uppercase tracking-wider opacity-70">
                   {profile.profile_source}
                 </Badge>
               )}
            </CardDescription>
          </div>
          {onEdit && (
            <Button 
              size="sm" 
              variant={isComplete ? "outline" : "default"} 
              onClick={onEdit}
              className={cn(
                "h-9 font-bold transition-all",
                !isComplete && "bg-amber-500 hover:bg-amber-600 text-white shadow-lg shadow-amber-500/20"
              )}
            >
              {isComplete ? "Revisar" : "Completar Agora"}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-bold uppercase tracking-widest text-muted-foreground opacity-70">Maturidade do Contexto</span>
            <span className={cn(
              "font-black px-2 py-0.5 rounded-full",
              completeness >= 95 ? "bg-emerald-100 text-emerald-700" : 
              completeness >= 70 ? "bg-blue-100 text-blue-700" : 
              "bg-amber-100 text-amber-700"
            )}>
              {completeness}%
            </span>
          </div>
          <Progress 
            value={completeness} 
            className="h-2" 
          />
        </div>

        {pending.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Campos pendentes ({pending.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {pending.map((f: string) => {
                const isCritical = CRITICAL_FIELDS.includes(f);
                return (
                  <Badge 
                    key={f} 
                    variant={isCritical ? "default" : "secondary"} 
                    className={cn(
                      "text-[10px] py-0 h-5",
                      isCritical ? "bg-amber-100 text-amber-700 hover:bg-amber-200 border-amber-200 shadow-none" : ""
                    )}
                  >
                    {FIELD_LABELS[f] || f}
                  </Badge>
                );
              })}
            </div>
          </div>
        )}

        {!isComplete && (
          <div className="rounded-xl bg-amber-500/5 border border-amber-500/10 p-3 mt-4">
            <div className="flex items-start gap-2 text-amber-800">
              <AlertCircle className="size-3.5 mt-0.5 shrink-0" />
              <p className="text-[11px] leading-relaxed">
                <span className="font-bold">Atenção:</span> Alguns módulos estão com acesso limitado. 
                Complete os campos marcados para liberar 100% da plataforma.
              </p>
            </div>
          </div>
        )}

        {isComplete && (
          <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/10 p-3 mt-4">
            <div className="flex items-start gap-2 text-emerald-800">
              <CheckCircle2 className="size-3.5 mt-0.5 shrink-0" />
              <p className="text-[11px] leading-relaxed">
                <span className="font-bold">Perfil Blindado:</span> Seu contexto está 100% validado. 
                A IA agora gera conteúdos com máxima precisão para seu negócio.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}