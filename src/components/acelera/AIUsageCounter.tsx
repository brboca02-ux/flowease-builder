import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AlertCircle, Zap, ShieldAlert, BarChart3 } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export function AIUsageCounter() {
  const { data: usage, isLoading } = useQuery({
    queryKey: ["ai-usage-today"],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return null;

      const { data, error } = await supabase
        .from("ai_usage_counters")
        .select("*")
        .eq("user_id", session.user.id)
        .eq("usage_date", new Date().toISOString().split('T')[0]);
      
      if (error) throw error;
      
      // Agregar dados se houver múltiplos provedores/modelos
      const stats = (data || []).reduce((acc, curr) => ({
        success: acc.success + (curr.success_count || 0),
        failed: acc.failed + (curr.failed_count || 0),
        limit: Math.max(acc.limit, curr.estimated_limit || 10),
        lastError: curr.last_error || acc.lastError
      }), { success: 0, failed: 0, limit: 10, lastError: "" });
      
      return stats;
    },
    refetchInterval: 30000 // Atualiza a cada 30s
  });

  if (isLoading || !usage) return null;

  const percent = Math.min(100, (usage.success / usage.limit) * 100);
  const isLimitReached = usage.success >= usage.limit;
  const hasRateLimitError = usage.lastError?.includes("429") || usage.lastError?.includes("rate limit");

   return (
     <div className="flex flex-col gap-3 rounded-xl border border-white/5 bg-slate-950/40 p-4 backdrop-blur-sm shadow-[0_0_20px_-10px_rgba(251,191,36,0.2)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="size-4 text-amber-500" />
          <span className="text-xs font-bold uppercase tracking-widest text-white/60">Consumo Diário</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Zap className={cn("size-3", isLimitReached ? "text-red-500" : "text-amber-500")} />
          <span className="font-mono text-[11px] font-bold text-white/90">
            {usage.success} / {usage.limit}
          </span>
        </div>
      </div>

      <Progress value={percent} className={cn("h-1.5", isLimitReached ? "bg-red-500/20" : "bg-white/5")} />

      <div className="flex flex-wrap gap-4 text-[10px]">
        <div className="flex items-center gap-1.5 text-white/40">
          <div className="size-1.5 rounded-full bg-emerald-500" />
          <span>{usage.success} Sucessos</span>
        </div>
        <div className="flex items-center gap-1.5 text-white/40">
          <div className="size-1.5 rounded-full bg-red-500" />
          <span>{usage.failed} Falhas</span>
        </div>
      </div>

      {(isLimitReached || hasRateLimitError) && (
        <div className={cn(
          "flex items-start gap-2 rounded-lg p-2.5 text-[10px] leading-relaxed",
          hasRateLimitError ? "bg-red-500/10 text-red-300 border border-red-500/20" : "bg-amber-500/10 text-amber-300 border border-amber-500/20"
        )}>
          {hasRateLimitError ? (
            <ShieldAlert className="size-3.5 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-bold uppercase tracking-tight">
              {hasRateLimitError ? "Limite de Provedor Atingido (429)" : "Limite Interno Diário"}
            </p>
            <p className="opacity-80 mt-0.5">
              {hasRateLimitError 
                ? "A Lovable restringiu novas gerações por agora. O Motor foi pausado preventivamente." 
                : "Você atingiu sua cota segura de 10 gerações/dia. Entre em contato para expandir."}
            </p>
          </div>
        </div>
      )}
      
      {usage.failed > 0 && !hasRateLimitError && usage.lastError && (
        <p className="text-[9px] text-white/20 italic truncate">
          Último erro: {usage.lastError.substring(0, 50)}...
        </p>
      )}
    </div>
  );
}
