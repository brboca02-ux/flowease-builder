 import { supabase } from "@/integrations/supabase/client";
 import { TrendCaptureEngine, RawTrend } from "./TrendCaptureEngine";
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
 }
 
 export interface SourceQuota {
   limit: number;
   remaining: number;
   resetAt: string;
   cooldownUntil?: string;
 }
 
 export class TrendAutomationService {
   private static engine = new TrendCaptureEngine();
   private static quotas: Record<string, SourceQuota> = {
     'google_news': { limit: 100, remaining: 100, resetAt: new Date().toISOString() },
     'youtube': { limit: 50, remaining: 50, resetAt: new Date().toISOString() },
     'reddit': { limit: 60, remaining: 60, resetAt: new Date().toISOString() },
     'wikimedia': { limit: 200, remaining: 200, resetAt: new Date().toISOString() },
     'stack_exchange': { limit: 30, remaining: 30, resetAt: new Date().toISOString() }
   };
 
   private static async createRun(): Promise<string> {
     const { data, error } = await supabase
       .from('trend_automation_runs')
       .insert([{ 
         status: 'running', 
         sources_attempted: Object.keys(this.quotas),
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
 
   private static async checkQuota(source: string): Promise<boolean> {
     const quota = this.quotas[source];
     if (!quota) return true;
 
     if (quota.cooldownUntil && new Date(quota.cooldownUntil) > new Date()) {
       return false;
     }
 
     if (quota.remaining <= 0) {
       const now = new Date();
       if (now > new Date(quota.resetAt)) {
         quota.remaining = quota.limit;
         quota.resetAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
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
 
   public static async runWeeklyCapture(profile?: ContentProfile) {
     const startTime = Date.now();
     const runId = await this.createRun();
     const stats: ExecutionStats = {
       id: runId,
       status: 'running',
       startedAt: new Date().toISOString(),
       sourcesAttempted: Object.keys(this.quotas),
       signalsCaptured: 0,
       signalsBlocked: 0,
       signalsDeduplicated: 0,
       failures: []
     };
 
     try {
       const sources = Object.keys(this.quotas);
       const results: RawTrend[] = [];
 
       for (const source of sources) {
         if (!(await this.checkQuota(source))) {
           stats.failures.push({ source, error: 'Quota exceeded or cooldown active', code: 'QUOTA_EXCEEDED' });
           continue;
         }
 
         let retryCount = 0;
         let success = false;
         while (retryCount < 3 && !success) {
           try {
             // Simulate or call specific source fetchers
             // In a real scenario, the engine would have source-specific fetchers
             const sourceTrends = await this.fetchFromSource(source, profile);
             results.push(...sourceTrends);
             
             const quota = this.quotas[source];
             quota.remaining = Math.max(0, quota.remaining - 1);
             
             // Check if we are near limit (e.g., 5%)
             if (quota.remaining < quota.limit * 0.05) {
               quota.cooldownUntil = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(); // 6h cooldown
             }
 
             success = true;
   private static async fetchFromSource(source: string, profile?: ContentProfile): Promise<RawTrend[]> {
     const keywords = profile?.niche ? [profile.niche, 'novidades', 'tendências'] : ['mercado', 'inovação'];
     
     switch (source) {
       case 'google_news':
         return this.engine.fetchNews(keywords);
       case 'youtube':
         // Simulate YouTube fetch or call engine method if implemented
         return []; 
       case 'reddit':
         return [];
       case 'wikimedia':
         return [];
       case 'stack_exchange':
         return [];
       default:
         return [];
     }
   }
 
           } catch (error: any) {
             retryCount++;
             if (retryCount < 3) await this.backoff(retryCount);
             else stats.failures.push({ source, error: error.message || 'Unknown error' });
           }
         }
       }
 
       // Process the results using the engine but passing the runId
       // We need to modify the engine to accept execution_id
       const ranked = await this.engine.getRankedTrends(profile, runId);
       
       stats.signalsCaptured = ranked.length;
       stats.status = stats.failures.length > 0 ? 'partial_failure' : 'completed';
     } catch (error: any) {
       stats.status = 'failed';
       stats.failures.push({ source: 'global', error: error.message });
     } finally {
       stats.endedAt = new Date().toISOString();
       stats.durationMs = Date.now() - startTime;
       
       await this.updateRun(runId, {
         status: stats.status,
         ended_at: stats.endedAt,
         signals_captured: stats.signalsCaptured,
         signals_blocked: stats.signalsBlocked,
         signals_deduplicated: stats.signalsDeduplicated,
         failures: stats.failures,
         duration_ms: stats.durationMs
       });
     }
 
     return stats;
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
 }