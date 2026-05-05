import { useAuth } from "@/lib/auth";
import { useContentProfile, useUpsertContentProfile } from "@/lib/agenda-api";
import { calculateCompleteness, isUserFullyValidated, CRITICAL_FIELDS, getReadablePendingFields, FIELD_LABELS } from "@/lib/profile-utils";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertCircle, ChevronRight, Search, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

export function ProfileStatusCard({ onEdit }: { onEdit?: () => void }) {
  const { bootstrapStage, refreshIsAdapted } = useAuth();
  const { data: profile, isLoading } = useContentProfile();
  const upsert = useUpsertContentProfile();
  const qc = useQueryClient();

  if (isLoading || bootstrapStage !== "ready") {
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

  // Consistency: Use central validation rule from profile-utils
  const isComplete = isUserFullyValidated(profile);
  const { completeness, pendingFields: pending, isAdapted } = calculateCompleteness(profile);

    const missingCritical = pending.filter(f => CRITICAL_FIELDS.includes(f));
    const missingSecondary = pending.filter(f => !CRITICAL_FIELDS.includes(f));
    const readablePending = getReadablePendingFields([...missingCritical, ...missingSecondary]).slice(0, 8);

    // Human-friendly description for exactly missing monitored fields
    const onlyMonitoringMissing = missingCritical.length > 0 && 
      missingCritical.every(f => ["services_list", "monitored_keywords"].includes(f)) &&
      missingCritical.length === (pending.filter(f => ["services_list", "monitored_keywords"].includes(f)).length);

    const monitoringPendingLabels = missingCritical
      .filter(f => ["services_list", "monitored_keywords"].includes(f))
      .map(f => FIELD_LABELS[f]);

  const handleRevalidate = async () => {
    try {
      // Força recálculo no backend re-enviando os mesmos confirmed_fields.
      // A RPC sanitiza e recomputa is_adapted/pending_fields/completeness.
      const result = await upsert.mutateAsync({
        confirmed_fields: profile.confirmed_fields || [],
      } as any);
      await qc.invalidateQueries({ queryKey: ["content-profile"] });
      if (result?.is_adapted) {
        refreshIsAdapted?.(true, result as any);
        toast.success("Perfil revalidado", {
          description: "Tudo certo: contexto blindado.",
        });
      } else {
        const pend = ((result as any)?.pending_fields as string[] | undefined) || [];
         const missingCrit = pend.filter((f) => CRITICAL_FIELDS.includes(f));
         refreshIsAdapted?.(false, result as any);
         toast.warning(missingCrit.length ? "Perfil Incompleto" : "Perfil para Revisão", {
           description: missingCrit.length
             ? `Faltam dados obrigatórios: ${missingCrit.map((f) => FIELD_LABELS[f] || f).join(", ")}.`
             : "Os campos críticos estão preenchidos, mas falta confirmar a validade de alguns deles.",
           action: {
             label: "Corrigir Agora",
             onClick: () => {
               const first = missingCrit[0] || pend[0];
               handleScrollToField(first);
             }
           }
         });
      }
    } catch (e: any) {
      toast.error("Falha ao revalidar perfil", { description: e?.message });
    }
  };

  const handleScrollToField = (fieldId: string) => {
    const el = document.getElementById(`field-${fieldId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-4', 'ring-amber-500/50', 'ring-offset-2', 'z-50');
      setTimeout(() => el.classList.remove('ring-4', 'ring-amber-500/50', 'ring-offset-2', 'z-50'), 4000);
      const input = el.querySelector('input, select, textarea') as HTMLElement;
      if (input) input.focus();
    }
  };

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
                    Otimizado
                  </Badge>
                ) : completeness > 60 ? (
                  <Badge variant="outline" className="border-emerald-200 text-emerald-600 bg-emerald-50">
                    Pronto para Personalização
                  </Badge>
                ) : profile.profile_status === 'pending_review' ? (
                  <Badge variant="outline" className="border-blue-200 text-blue-600 bg-blue-50">
                    Revisar Perfil
                  </Badge>
                ) : (
                  <Badge variant="outline" className="border-amber-200 text-amber-600 bg-amber-50">
                    Perfil Básico Ativo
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
      <CardContent className="space-y-6 pb-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            <span>Maturidade do Contexto</span>
            <span className={cn(isComplete ? "text-emerald-600" : "text-amber-600")}>{completeness}%</span>
          </div>
          <Progress value={completeness} className={cn("h-1.5", isComplete ? "[&>div]:bg-emerald-500" : "[&>div]:bg-amber-500")} />
        </div>

         {!isComplete && (
           <div className="space-y-3 p-4 rounded-xl bg-amber-500/5 border border-amber-500/10 animate-in fade-in slide-in-from-top-2 duration-500">
             <p className="text-[10px] font-black uppercase tracking-widest text-amber-700 flex items-center gap-1.5">
               <Search className="size-3" />
                {missingCritical.length > 0 ? "Diagnóstico: Recomendado para IA" : "Diagnóstico: Otimização Disponível"}
             </p>
             
             {readablePending.length > 0 ? (
               <div className="flex flex-wrap gap-1.5">
                 {readablePending.map((field) => (
                   <Badge 
                     key={field.id} 
                     variant="outline" 
                     className={cn(
                       "text-[10px] py-1.5 px-3 cursor-pointer transition-all hover:scale-105 active:scale-95 group flex items-center gap-1.5",
                       CRITICAL_FIELDS.includes(field.id) 
                         ? "border-amber-500/40 text-amber-800 bg-amber-500/10 font-bold shadow-sm" 
                         : "text-muted-foreground border-muted-foreground/20"
                     )}
                     onClick={() => handleScrollToField(field.id)}
                   >
                     {CRITICAL_FIELDS.includes(field.id) && <AlertCircle className="size-2.5 text-amber-600" />}
                     {field.label}
                     <ChevronRight className="size-2.5 ml-1 opacity-0 group-hover:opacity-100 transition-opacity" />
                   </Badge>
                 ))}
                 {pending.length > 8 && (
                   <span className="text-[9px] text-muted-foreground self-center ml-1">
                     + {pending.length - 8} outros
                   </span>
                 )}
               </div>
             ) : (
               <p className="text-[11px] text-amber-600 italic">Analizando pendências estruturais...</p>
             )}
             
             {missingCritical.length > 0 && (
               <p className="text-[9px] text-amber-600/80 font-medium leading-tight">
                 * Campos em destaque são obrigatórios para liberar o acesso completo.
               </p>
             )}
           </div>
         )}

        <div className={cn(
          "p-3 rounded-xl border flex items-start gap-2.5",
          isComplete ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-800" : "bg-amber-500/5 border-amber-500/10 text-amber-800"
        )}>
          {isComplete ? <CheckCircle2 className="size-4 shrink-0 mt-0.5" /> : <AlertCircle className="size-4 shrink-0 mt-0.5" />}
          <p className="text-[11px] leading-relaxed">
            {isComplete 
              ? "Seu perfil está 100% blindado e validado. A IA agora opera com precisão total." 
              : onlyMonitoringMissing
                ? `A IA recomenda preencher seus ${monitoringPendingLabels.join(" e ")} para melhor assertividade.`
                : "Aprimore os campos acima para que a IA gere conteúdos 100% personalizados para seu negócio."}
          </p>
        </div>
      </CardContent>
      <CardFooter className="pt-2 pb-5">
        <div className="w-full flex flex-col gap-2">
          <Button
            onClick={onEdit}
            className={cn(
              "w-full h-10 font-bold gap-2 shadow-sm transition-all active:scale-[0.98]",
              isComplete ? "variant-outline" : "bg-amber-500 hover:bg-amber-600 text-white border-0 shadow-amber-500/20"
            )}
          >
            {isComplete ? "Revisar Contexto" : "Completar Agora"}
            <ChevronRight className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRevalidate}
            disabled={upsert.isPending}
            className="w-full h-8 gap-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className={cn("size-3", upsert.isPending && "animate-spin")} />
            {upsert.isPending ? "Revalidando..." : "Revalidar perfil"}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}