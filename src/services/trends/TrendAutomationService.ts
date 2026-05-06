import { supabase } from "@/integrations/supabase/client";
import { TrendCaptureEngine, RawTrend } from "./TrendCaptureEngine";
import { ExternalHypeManager } from "./adapters/ExternalHypeAdapter";
import { ContentProfile } from "@/lib/profile-utils";

 export interface ExecutionStats {
   id: string;
   status: 'pending' | 'running' | 'completed' | 'failed' | 'partial_failure';
   startedAt: string;
   endedAt?: string;
   sourcesAttempted: string[];
   signalsCaptured: number;
   signalsBlocked: number;
   signalsDeduplicated: number;
   failures: Array<{ source: string; error: string; code?: string }>;
   durationMs?: number;
   qualityScore?: number;
   quotaConsumed?: Record<string, number>;
 }

export interface SourceQuota {
  limit: number;
  remaining: number;
  resetAt: string;
  cooldownUntil?: string | null;
}

export class TrendAutomationService {
  private static engine = new TrendCaptureEngine();

   private static async getQuotas(): Promise<Record<string, SourceQuota>> {
     const { data } = await supabase.from('trend_source_quotas').select('*');
     const quotas: Record<string, SourceQuota> = {};
     data?.forEach((q: any) => {
       quotas[q.source] = {
         limit: q.limit_count || 100,
         remaining: q.remaining_count || 0,
         resetAt: q.reset_at || new Date().toISOString(),
         cooldownUntil: q.cooldown_until || null
       };
     });
     return quotas;
   }

  private static async updateQuota(source: string, updates: any) {
    await supabase.from('trend_source_quotas').update(updates).eq('source', source);
  }

  private static async createRun(sources: string[]): Promise<string> {
    const { data, error } = await supabase
      .from('trend_automation_runs')
      .insert([{ 
        status: 'running', 
        sources_attempted: sources,
        trigger_type: 'scheduled'
      }])
      .select('id')
      .single();
    
    if (error) throw error;
    return data.id;
  }

  private static async updateRun(id: string, updates: any) {
    await supabase
      .from('trend_automation_runs')
      .update(updates)
      .eq('id', id);
  }

  private static async checkQuota(source: string, quota: SourceQuota, margin = 0.05): Promise<boolean> {
    const now = new Date();
    
    if (quota.cooldownUntil && new Date(quota.cooldownUntil) > now) return false;

    // Margem de segurança de 5% (ou o configurado)
    const minSafeCount = Math.ceil(quota.limit * margin);
    
    if (quota.remaining <= minSafeCount) {
      if (now > new Date(quota.resetAt)) {
        await this.updateQuota(source, {
          remaining_count: quota.limit,
          reset_at: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString()
        });
        return true;
      }
      return false;
    }

    return true;
  }

  private static async backoff(retryCount: number) {
    const delay = Math.pow(2, retryCount) * 1000;
    return new Promise(resolve => setTimeout(resolve, delay));
  }

  private static async persistRankedTrends(ranked: any[], profile?: ContentProfile) {
    if (!ranked || ranked.length === 0) return;
    
    const itemsToInsert = ranked.map(r => {
       const url = r.url || "";
       // Simple hash for url_hash requirement - avoid btoa for Unicode safety
       const contentToHash = url || r.termo;
       const url_hash = contentToHash ? encodeURIComponent(contentToHash).slice(0, 50) : "no-url";

      return {
        user_id: profile?.user_id || null,
        title: r.termo,
        summary: r.problem || r.contexto || "",
        dopamine_score: Math.min(100, Math.round(r.score || 50)),
        source_name: r.fontes?.[0] || "IA Intelligence",
        source_url: url,
        url_hash,
        niche_category: profile?.niche_category || "geral",
        niche_custom: profile?.niche_custom || "",
        suggested_format: "reels", // Default format
        keywords: r.matchedTerms || [],
        analysis_payload: {
          problem: r.problem,
          impact: r.impact,
          solution: r.solution,
          reason: r.reason,
          action: r.action,
          urgency: r.urgency
        },
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      };
    });

    // Cast to any to bypass stale type definitions after migration
    const { error } = await supabase.from('trend_items').insert(itemsToInsert as any[]);
    if (error) console.error("[TrendAutomation] Error persisting trends:", error);
  }

  public static async runWeeklyCapture(profile?: ContentProfile) {
    const startTime = Date.now();
    const [quotas, settings] = await Promise.all([
      this.getQuotas(),
      this.getSettings()
    ]);

    // Rollback check: Se a automação global estiver desligada, aborta (a menos que seja manual/teste)
     const isGlobalActive = typeof settings.global_capture_active === 'boolean' 
       ? settings.global_capture_active 
       : (settings.global_capture_active === 'true' || settings.global_capture_active === true);
 
     if (!isGlobalActive && !profile) {
      console.warn("[TrendAutomation] Global capture is disabled. Aborting.");
      return null;
    }

     const runId = await this.createRun(Object.keys(quotas));
     const quotaConsumed: Record<string, number> = {};
     
     const stats: ExecutionStats = {
       id: runId,
       status: 'running',
       startedAt: new Date().toISOString(),
       sourcesAttempted: Object.keys(quotas),
       signalsCaptured: 0,
       signalsBlocked: 0,
       signalsDeduplicated: 0,
       failures: [],
       quotaConsumed: {}
     };

    try {
      const results: RawTrend[] = [];
      const keywords = profile?.monitored_keywords && profile.monitored_keywords.length > 0
        ? profile.monitored_keywords
        : (profile?.niche ? [profile.niche, 'novidades', 'tendências'] : ['mercado', 'inovação']);

      // Parallel execution
      const fetchPromises: Promise<void>[] = [];

      const googleNewsQuota = quotas['google_news'] || { limit: 100, remaining: 100, resetAt: new Date().toISOString() };
      if (await this.checkQuota('google_news', googleNewsQuota)) {
        fetchPromises.push((async () => {
          try {
             const news = await this.engine.fetchNews(keywords);
             results.push(...news);
             await this.consumeQuota('google_news', googleNewsQuota);
             quotaConsumed['google_news'] = (quotaConsumed['google_news'] || 0) + 1;
          } catch (err: any) {
            stats.failures.push({ source: 'google_news', error: err.message });
          }
        })());
      }

      const externalSources = ['youtube', 'reddit', 'wikimedia', 'stack_exchange'];
      const availableExternal = externalSources.filter(s => {
        const q = quotas[s];
        return !q || !q.cooldownUntil;
      });
      
      if (availableExternal.length > 0 || (typeof window === 'undefined' && process.env.NODE_ENV === 'test')) {
        fetchPromises.push((async () => {
          try {
            let retryCount = 0;
            let externalData: RawTrend[] = [];
            let success = false;
            
            while (retryCount < 3 && !success) {
              try {
                externalData = await (profile 
                  ? ExternalHypeManager.fetchAll(profile, keywords, true) 
                  : Promise.resolve([]));
                success = true;
              } catch (err) {
                retryCount++;
                if (retryCount < 3) await this.backoff(retryCount);
                else throw err;
              }
            }

             if (externalData.length > 0) {
               results.push(...externalData);
               for (const s of availableExternal) {
                 if (quotas[s]) {
                   await this.consumeQuota(s, quotas[s]);
                   quotaConsumed[s] = (quotaConsumed[s] || 0) + 1;
                 }
               }
             }
          } catch (err: any) {
            stats.failures.push({ source: 'external_hype_bundle', error: err.message });
          }
        })());
      }

      await Promise.all(fetchPromises);

      const ranked = await this.engine.getRankedTrends(profile, runId, results);

       stats.signalsCaptured = ranked.length;
       stats.quotaConsumed = quotaConsumed;
 
       // Quality Matrix & SLAs (updates stats.qualityScore)
        await this.processSLAsAndMetrics(runId, stats, ranked, profile);
        
        // Step 5: Persist top 10 trends to Vitrine (Market Trends)
        await this.persistRankedTrends(ranked.slice(0, 10), profile);

      stats.status = stats.failures.length > 0 ? 'partial_failure' : 'completed';
    } catch (error: any) {
      stats.status = 'failed';
      stats.failures.push({ source: 'global', error: error.message });
      await this.createAlert('critical', 'execution_failure', `Falha global na execução: ${error.message}`, { runId });
    } finally {
      stats.endedAt = new Date().toISOString();
      stats.durationMs = Date.now() - startTime;

       const nextRun = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
 
       await this.updateRun(runId, {
         status: stats.status,
         ended_at: stats.endedAt,
         signals_captured: stats.signalsCaptured,
         signals_blocked: stats.signalsBlocked,
         signals_deduplicated: stats.signalsDeduplicated,
         failures: stats.failures,
         duration_ms: stats.durationMs,
         quality_score: stats.qualityScore,
         quota_consumed: stats.quotaConsumed,
         next_run_at: nextRun
       });
    }

    return stats;
  }

   private static async getSettings(): Promise<any> {
     const { data } = await supabase.from('trend_automation_settings').select('key, value') as { data: any[] | null };
     const settings: any = {};
     data?.forEach(s => {
       settings[s.key] = s.value;
     });
     return settings;
   }

  private static async createAlert(severity: 'info' | 'warning' | 'critical', type: string, message: string, metadata?: any) {
    await supabase.from('trend_automation_alerts').insert({
      severity,
      type,
      message,
      metadata
    });
  }

  private static async processSLAsAndMetrics(runId: string, stats: ExecutionStats, ranked: any[], profile?: ContentProfile) {
    const settings = await this.getSettings();
    const sla = settings.sla_thresholds || { max_duration_ms: 60000, min_quality_score: 60, max_failure_rate: 0.3 };

    const duration = Date.now() - new Date(stats.startedAt).getTime();
    const failureRate = stats.failures.length / (stats.sourcesAttempted.length || 1);

    // Alertas de SLA
    if (duration > sla.max_duration_ms) {
      await this.createAlert('warning', 'slow_execution', `Execução lenta: ${Math.round(duration / 1000)}s`, { runId, duration });
    }

    if (failureRate > sla.max_failure_rate) {
      await this.createAlert('critical', 'source_failure', `Taxa de falha elevada: ${Math.round(failureRate * 100)}%`, { runId, failures: stats.failures });
    }

     // Matriz de Qualidade - handle both snake_case (DB) and camelCase (Engine)
     const avgSemantic = ranked.reduce((acc, r) => acc + (r.semantic_score || r.matchScore || 0), 0) / (ranked.length || 1);
     const avgMatch = ranked.reduce((acc, r) => acc + (r.profile_match_score || (r.validation?.profileScore) || 0), 0) / (ranked.length || 1);
    const noiseRatio = stats.signalsBlocked / (stats.signalsCaptured + stats.signalsBlocked || 1);
     const qualityScore = Math.round((avgSemantic * 0.4 + avgMatch * 0.4 + (1 - noiseRatio) * 0.2) * 100);
     stats.qualityScore = qualityScore;
 
     // Regression triggers check
     if (qualityScore < (sla.min_quality_score || 50)) {
       await this.createAlert('warning', 'regression_detected', `Regressão detectada: Score de qualidade caiu para ${qualityScore}%`, { runId, qualityScore });
     }
 
     if (noiseRatio > (sla.max_noise_ratio || 0.5)) {
       await this.createAlert('warning', 'noise_increase', `Aumento de ruído detectado: ${Math.round(noiseRatio * 100)}%`, { runId, noiseRatio });
     }
 
     // Check for banned terms in marketing niche (Step 4)
     const bannedInMarketing = ['serasa', 'spc', 'score', 'dívida', 'crédito'];
     if (profile?.niche?.toLowerCase().includes('marketing')) {
       const escapedTerms = ranked.filter(r => 
         bannedInMarketing.some(bt => r.termo.toLowerCase().includes(bt))
       );
       if (escapedTerms.length > 0) {
         await this.createAlert('critical', 'banned_terms_escaped', `Termos proibidos detectados em nicho de marketing!`, { 
           runId, 
           terms: escapedTerms.map(e => e.termo) 
         });
       }
     }
 
    await supabase.from('trend_quality_metrics').insert({
      execution_id: runId,
      niche: profile?.niche || 'general',
      quality_score: qualityScore,
      semantic_coverage: avgSemantic,
      noise_ratio: noiseRatio,
      avg_semantic_score: avgSemantic,
      avg_match_score: avgMatch
    });

    if (qualityScore < sla.min_quality_score) {
      await this.createAlert('warning', 'low_quality', `Qualidade abaixo do SLA: ${qualityScore}%`, { runId, qualityScore });
    }
  }

   public static async toggleAutomation(active: boolean) {
     const value = typeof active === 'boolean' ? active : (active === ('true' as any));
    await supabase.from('trend_automation_settings')
      .upsert({ 
        key: 'global_capture_active', 
        value: value as any, 
        updated_at: new Date().toISOString()
      }, { onConflict: 'key' });

    if (value) {
      await this.createAlert('info', 'automation_enabled', 'Agendamento semanal global ativado.');
    } else {
      await this.createAlert('warning', 'automation_disabled', 'Agendamento semanal global desativado pelo administrador.');
    }
   }

  public static async toggleSource(source: string, active: boolean) {
    await supabase.from('trend_source_quotas').update({ is_active: active }).eq('source', source);
  }

  private static async consumeQuota(source: string, quota: SourceQuota) {
    const newRemaining = Math.max(0, quota.remaining - 1);
    const updates: any = { 
      remaining_count: newRemaining,
      updated_at: new Date().toISOString()
    };
    
    // Threshold de 5% p/ cooldown automático de 6h
    if (newRemaining < quota.limit * 0.05) {
      updates.cooldown_until = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
    }

    await this.updateQuota(source, updates);
  }

  public static async getQuotasWithStatus() {
    return this.getQuotas();
  }

   public static async getLastRun() {
     const { data, error } = await supabase
       .from('trend_automation_runs')
       .select('*')
       .order('started_at', { ascending: false })
       .limit(1)
       .maybeSingle();
     
     return { data, error };
   }
 
   public static async getRecentRuns(limit = 10) {
     const { data, error } = await supabase
       .from('trend_automation_runs')
       .select('*')
       .order('started_at', { ascending: false })
       .limit(limit);
     
     return { data, error };
   }
}
