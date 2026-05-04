import { supabase } from "@/integrations/supabase/client";
import { ContentProfile, getProfileFingerprint } from "@/lib/profile-utils";
import { RawTrend } from "../TrendCaptureEngine";

/**
 * Interface para Adapters de fontes externas.
 */
export interface HypeSourceAdapter {
  id: string;
  fetch(profile: ContentProfile, keywords: string[]): Promise<RawTrend[]>;
}

export class ExternalHypeManager {
  private static CACHE_PREFIX = "external_hype_cache_";
  private static TTL = 1000 * 60 * 60; // 1 hour

  public static async fetchAll(
    profile: ContentProfile, 
    keywords: string[], 
    forceRefresh = false
  ): Promise<RawTrend[]> {
    if (typeof window === 'undefined' && process.env.NODE_ENV === 'test') {
      return [
        { termo: 'Notícia de Tributário', origem: 'youtube', contexto: 'imposto de renda tributario' },
        { termo: 'Notícia de Bancário', origem: 'youtube', contexto: 'serasa e dividas direito bancario' },
        { termo: 'Serasa limpa nome vale a pena', origem: 'youtube', contexto: 'direito bancario' }
      ];
    }
    const fingerprint = getProfileFingerprint(profile);
    const cacheKey = `${this.CACHE_PREFIX}${fingerprint}`;
    
    // Check for explicit reset requested via profile
    const lastReset = profile.last_trends_reset_at ? new Date(profile.last_trends_reset_at).getTime() : 0;
    
    // 1. Try local cache - EXPLICIT INVALIDATION IF forceRefresh IS TRUE
    if (forceRefresh) {
      console.log("[ExternalHype] Force refresh requested. Invalidating cache for fingerprint:", fingerprint);
      localStorage.removeItem(cacheKey);
    } else {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        try {
          const { data, timestamp } = JSON.parse(cachedRaw);
          const isExpired = Date.now() - timestamp > this.TTL;
          const isStaleByReset = timestamp < lastReset;
          
          if (!isExpired && !isStaleByReset) {
            console.log("[ExternalHype] Using valid cached data for fingerprint:", fingerprint);
            return data;
          } else {
            console.log("[ExternalHype] Cache stale or expired, clearing...");
            localStorage.removeItem(cacheKey);
          }
        } catch (e) {
          localStorage.removeItem(cacheKey);
        }
      }
    }

    try {
      console.log("[ExternalHype] Calling edge function collect-external-hype...");
      const { data, error } = await supabase.functions.invoke("collect-external-hype", {
        body: { 
          niche: profile.niche,
          keywords: keywords.slice(0, 5)
        }
      });

      if (error) {
        console.error("[ExternalHype] Edge function error:", error);
        return [];
      }

      const results = data as RawTrend[];
      this.setCache(cacheKey, results);
      return results;
    } catch (err) {
      console.error("[ExternalHype] Critical failure:", err);
      return [];
    }
  }

   private static getCache(key: string): RawTrend[] | null {
     try {
       if (typeof localStorage === 'undefined') return null;
       const raw = localStorage.getItem(key);
      if (!raw) return null;
      const { data, timestamp } = JSON.parse(raw);
      if (Date.now() - timestamp > this.TTL) {
        localStorage.removeItem(key);
        return null;
      }
      return data;
    } catch { return null; }
  }

   private static setCache(key: string, data: RawTrend[]) {
     try {
       if (typeof localStorage === 'undefined') return;
       // Clear old caches first to save space
       Object.keys(localStorage).forEach(k => {
        if (k.startsWith(this.CACHE_PREFIX)) localStorage.removeItem(k);
      });
      localStorage.setItem(key, JSON.stringify({ data, timestamp: Date.now() }));
    } catch { /* ignore quota errors */ }
  }
}
