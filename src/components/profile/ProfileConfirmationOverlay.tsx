 import { useState, useEffect, useRef } from "react";
  import { useContentProfile, useUpsertContentProfile, useProfileAuditLog, useTrends } from "@/lib/agenda-api";
  import { useNavigate, useSearch } from "@tanstack/react-router";
  import { isSafePath } from "@/lib/utils";
import { calculateCompleteness, CRITICAL_FIELDS, getReadablePendingFields, FIELD_LABELS } from "@/lib/profile-utils";
import { ProfilePayloadSchema } from "@/lib/profile-schema";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
   import { CheckCircle2, AlertCircle, Sparkles, ShieldCheck, ChevronRight, Info, RotateCcw, History, Clock, FileDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

 export function ProfileConfirmationOverlay() {
   const { data: profile, isLoading, error: profileError } = useContentProfile();
   const updateProfile = useUpsertContentProfile();
    const [confirming, setConfirming] = useState(false);
     const [rpcError, setRpcError] = useState<{ field?: string; message: string } | null>(null);
     const fieldRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const { data: auditLogs } = useProfileAuditLog();
    const { refreshAll: refreshTrends } = useTrends();
    const navigate = useNavigate();
    const search = useSearch({ strict: false }) as any;
   const [showAudit, setShowAudit] = useState(false);
 
   const handleExportContext = () => {
     if (!profile) return;
     const exportData = {
       company_name: profile.company_name,
       niche: profile.niche,
       core_offer: profile.core_offer,
       site_url: profile.site_url,
       primary_cta: profile.primary_cta,
       communication_tone: profile.communication_tone,
       short_description: profile.short_description,
       fields_metadata: profile.fields_metadata,
       confirmed_fields: profile.confirmed_fields,
       pending_fields: profile.pending_fields,
       profile_status: profile.profile_status,
       is_adapted: profile.is_adapted,
       exported_at: new Date().toISOString()
     };
     
     const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
     const url = URL.createObjectURL(blob);
     const a = document.createElement("a");
     a.href = url;
     a.download = `perfil-contexto-${new Date().getTime()}.json`;
     a.click();
     URL.revokeObjectURL(url);
     toast.success("Contexto exportado!");
   };

  if (isLoading || !profile) return null;

   const { unconfirmedFields, pendingFields, isAdapted } = calculateCompleteness(profile);
   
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

    // Campos críticos que estão realmente vazios (não apenas não confirmados)
    const criticalPending = pendingFields.filter(f => CRITICAL_FIELDS.includes(f));
    const hasRealPendencies = criticalPending.length > 0;

  // Only show if there are unconfirmed critical fields and we aren't yet "adapted"
  if (isAdapted || unconfirmedFields.length === 0) return null;

  async function handleConfirm() {
    if (!profile) return;
    setConfirming(true);
    setRpcError(null);
     try {
        // 1. Local Validation with Schema before RPC
        const filledCriticalFields = CRITICAL_FIELDS.filter(f => {
          const val = profile[f as keyof typeof profile];
          return val !== null && val !== undefined && 
            (Array.isArray(val) ? val.length > 0 : String(val).trim().length > 0);
        });

        // Validate each field that is being confirmed
        for (const field of filledCriticalFields) {
          const val = profile[field as keyof typeof profile];
          const result = ProfilePayloadSchema.safeParse({ [field]: val });
          if (!result.success) {
            const error = result.error.errors[0];
            const errorMsg = `${FIELD_LABELS[field] || field}: ${error.message}`;
            setRpcError({ field, message: error.message });
            toast.error("Erro de validação", { description: errorMsg });
            fieldRefs.current[field]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setConfirming(false);
            return;
          }
        }

        const nextConfirmedFields = Array.from(new Set([
          ...(profile.confirmed_fields || []), 
          ...filledCriticalFields
        ]));
       
       console.log("[ProfileConfirmation] Tentando confirmar perfil...", { confirmed_fields: nextConfirmedFields });
 
       const result = await updateProfile.mutateAsync({
         confirmed_fields: nextConfirmedFields
       }) as any;
 
        if (result?.success === false) {
          const firstError = result.errors?.[0];
          setRpcError(firstError || { message: "Erro de validação no servidor" });
          
          if (firstError?.field) {
            fieldRefs.current[firstError.field]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }

          const errorMsg = firstError 
            ? `${FIELD_LABELS[firstError.field] || firstError.field}: ${firstError.message}`
            : "Erro de validação no servidor";

          toast.error("Pendência encontrada", { description: errorMsg });
          return;
        }
 
       const isNowAdapted = !!result.is_adapted;
 
       // 2. Invalidate Caches and Trigger Refresh for dependent modules
       console.log("[ProfileConfirmation] Sincronizando módulos dependentes...");
       await refreshTrends();

       toast.success("Perfil confirmado!", {
         description: isNowAdapted 
           ? "Sua conta agora está totalmente adaptada ao seu negócio."
           : "Algumas informações foram confirmadas com sucesso."
       });
  
       if (isNowAdapted) {
         const rawTarget = search.redirect || "/agenda/trends";
         const target = (isSafePath(rawTarget) ? String(rawTarget) : "/agenda/trends") as any;
         
         console.log("[ProfileConfirmation] Perfil Adaptado! Redirecionando para:", target);
         void navigate({ to: target, replace: true }).catch(() => {
           window.location.href = String(target);
         });
       }
     } catch (e: any) {
      console.error("[ProfileConfirmation] RPC Error:", e);
      const errorMsg = e.message || e.details || "Erro desconhecido ao processar a confirmação";
      setRpcError(errorMsg);
      toast.error("Erro ao confirmar perfil", {
        description: `Detalhes: ${errorMsg}`
      });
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
          {hasRealPendencies && (
            <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 space-y-3">
              <div className="flex items-center gap-2 text-amber-700">
                <AlertCircle className="size-4" />
                <span className="text-xs font-bold uppercase tracking-wider">Atenção: Perfil Incompleto</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Para validar seu perfil, você precisa preencher os campos críticos abaixo:
              </p>
              <div className="flex flex-wrap gap-2">
                {getReadablePendingFields(criticalPending).map(field => (
                  <Badge key={field.id} variant="outline" className="bg-amber-500/10 text-amber-700 border-amber-200 cursor-pointer hover:bg-amber-500/20" onClick={() => handleScrollToField(field.id)}>
                    {field.label}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {CRITICAL_FIELDS.map((fieldKey) => {
              const val = profile[fieldKey as keyof typeof profile];

              const isList = Array.isArray(val);
               const confirmed = (profile.confirmed_fields || []).includes(fieldKey);

                const metadata = (profile.fields_metadata as any)?.[fieldKey] || {};
                const suggestion = (profile.field_suggestions as any)?.[fieldKey];
                const source = metadata.source || profile.profile_source || "inferred";
               const confidence = metadata.confidence || "medium";
 
                const hasError = rpcError?.field === fieldKey;

                return (
                  <div 
                    key={fieldKey} 
                     ref={el => { fieldRefs.current[fieldKey] = el; }}
                    className={cn(
                      "group rounded-xl border p-3 transition-all relative overflow-hidden",
                      confirmed ? "bg-emerald-50/50 border-emerald-100" : "bg-white border-amber-200 shadow-sm ring-2 ring-amber-500/10",
                      hasError && "border-rose-500 ring-2 ring-rose-500/20 shadow-md"
                    )}
                  >
                   {!confirmed && (
                     <div className="absolute top-0 left-0 w-1 h-full bg-amber-500" />
                   )}
                   
                   <div className="flex items-center justify-between mb-2">
                       <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {FIELD_LABELS[fieldKey] || fieldKey}
                      </span>
                     {confirmed ? (
                       <CheckCircle2 className="size-3 text-emerald-500" />
                     ) : (
                       <Badge variant="outline" className="h-4 px-1.5 text-[8px] bg-amber-50 text-amber-600 border-amber-200 animate-pulse">
                         Pendente
                       </Badge>
                     )}
                   </div>
 
                   <div className="space-y-2">
                     <p className="text-sm font-bold line-clamp-3 text-foreground leading-tight">
                       {isList ? `${(val as string[]).length} itens configurados` : String(val || "Não preenchido")}
                     </p>
 
                     <div className="flex flex-wrap items-center gap-1.5">
                       <Badge variant="secondary" className="h-4 px-1.5 text-[7px] uppercase font-black tracking-tighter opacity-80">
                         {source === 'user_input' ? 'Usuário' : source === 'site_import' ? 'Site' : 'IA'}
                       </Badge>
                       
                       <Badge 
                         variant="outline" 
                         className={cn(
                           "h-4 px-1.5 text-[7px] uppercase font-black tracking-tighter",
                           confidence === 'high' ? "border-emerald-200 text-emerald-700 bg-emerald-50" :
                           confidence === 'medium' ? "border-amber-200 text-amber-700 bg-amber-50" :
                           "border-rose-200 text-rose-700 bg-rose-50"
                         )}
                       >
                         {confidence === 'high' ? 'Alta Confiança' : confidence === 'medium' ? 'Confiança Média' : 'Baixa Confiança'}
                       </Badge>
                     </div>
 
                      {suggestion && !confirmed && (
                        <div className="mt-2 p-2 rounded bg-blue-50 border border-blue-100 space-y-1">
                          <div className="flex items-center gap-1 text-[8px] font-bold text-blue-700 uppercase">
                            <Sparkles className="size-2.5" /> Sugestão da IA
                          </div>
                          <p className="text-[10px] text-blue-900 leading-tight italic">
                            "{suggestion.suggestion}"
                          </p>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-5 px-1.5 text-[8px] text-blue-700 hover:text-blue-800 hover:bg-blue-100/50 w-full justify-start"
                            onClick={async () => {
                              try {
                                 await updateProfile.mutateAsync({
                                   [fieldKey]: suggestion.suggestion,
                                   fields_metadata: {
                                     ...(profile.fields_metadata as any),
                                     [fieldKey]: {
                                       source: 'inferred',
                                       confidence: suggestion.confidence || 'medium',
                                       last_updated_at: new Date().toISOString()
                                     }
                                   },
                                   confirmed_fields: (profile.confirmed_fields || []).filter(cf => cf !== fieldKey),
                                   is_adapted: false
                                 });
                                 toast.success("Sugestão aplicada! Por favor, revise e confirme.");
                              } catch (e) {
                                toast.error("Erro ao aplicar sugestão");
                              }
                            }}
                          >
                            Aplicar melhoria
                          </Button>
                        </div>
                      )}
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
             <div className="flex flex-col gap-4 w-full">
                {rpcError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2 text-rose-800 text-xs animate-in fade-in slide-in-from-top-1">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold uppercase tracking-tight">Falha na Sincronização</p>
                      <p>
                        {rpcError.field ? `${FIELD_LABELS[rpcError.field] || rpcError.field}: ` : ""}
                        {rpcError.message}
                      </p>
                    </div>
                  </div>
                )}

               <div className="flex flex-col sm:flex-row gap-2 shrink-0 justify-end w-full sm:w-auto">
                 {hasRealPendencies && (
                   <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded border border-amber-200 animate-pulse">
                     <AlertCircle className="size-3" />
                     Faltam {criticalPending.length} campos obrigatórios
                   </div>
                 )}
                 <Button 
                   variant="outline" 
                   size="sm" 
                   onClick={handleExportContext} 
                   className="h-9 px-3 gap-2"
                 >
                   <FileDown className="size-4" />
                   <span className="hidden sm:inline">Exportar</span>
                 </Button>
                 <Button 
                   onClick={handleConfirm} 
                   disabled={confirming || hasRealPendencies}
                   className={cn(
                     "font-bold gap-2 px-6",
                     hasRealPendencies 
                       ? "bg-slate-200 text-slate-500 cursor-not-allowed" 
                       : "bg-emerald-600 hover:bg-emerald-700 text-white"
                   )}
                   title={hasRealPendencies ? `Preencha: ${criticalPending.map(f => FIELD_LABELS[f] || f).join(", ")}` : ""}
                 >
                   {confirming ? "Processando..." : "Confirmar Tudo"} <ChevronRight className="size-4" />
                 </Button>
               </div>
             </div>
           </div>
 
           {auditLogs && auditLogs.length > 0 && (
             <div className="border-t border-emerald-100 pt-4">
               <Button 
                 variant="ghost" 
                 size="sm" 
                 className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground gap-2 h-7 hover:bg-emerald-50"
                 onClick={() => setShowAudit(!showAudit)}
               >
                 <History className="size-3" /> 
                 {showAudit ? "Ocultar Histórico" : "Ver Histórico de Auditoria"}
               </Button>
               
               <AnimatePresence>
                 {showAudit && (
                   <motion.div 
                     initial={{ height: 0, opacity: 0 }}
                     animate={{ height: "auto", opacity: 1 }}
                     exit={{ height: 0, opacity: 0 }}
                     className="overflow-hidden mt-2 space-y-2"
                   >
                     {auditLogs.slice(0, 5).map((log) => (
                       <div key={log.id} className="text-[10px] flex items-start gap-2 p-2 rounded bg-white/50 border border-emerald-50">
                         <Clock className="size-3 mt-0.5 text-muted-foreground" />
                         <div className="flex-1">
                           <div className="flex items-center gap-1.5 mb-1">
                             <span className="font-bold text-emerald-700">{FIELD_LABELS[log.field_name] || log.field_name}</span>
                             <span className="text-muted-foreground">alterado</span>
                           </div>
                           <div className="grid grid-cols-2 gap-2 text-[9px]">
                             <div>
                               <span className="text-muted-foreground uppercase font-bold block mb-0.5 opacity-50 text-[7px]">Anterior</span>
                               <span className="line-clamp-1 italic text-muted-foreground">{log.old_value || "(vazio)"}</span>
                             </div>
                             <div>
                               <span className="text-emerald-600 uppercase font-bold block mb-0.5 text-[7px]">Novo</span>
                               <span className="line-clamp-1 font-medium">{log.new_value}</span>
                             </div>
                           </div>
                           <div className="mt-1 flex items-center justify-between text-[8px] text-muted-foreground/60">
                             <span>Fonte: {log.new_source || "inferred"}</span>
                             <span>{new Date(log.created_at!).toLocaleString('pt-BR')}</span>
                           </div>
                         </div>
                       </div>
                     ))}
                   </motion.div>
                 )}
               </AnimatePresence>
             </div>
           )}
         </CardContent>
       </Card>
     </motion.div>
  );
}

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(" ");
}