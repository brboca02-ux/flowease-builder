import { TrendAutomationService } from "./TrendAutomationService";
import { supabase } from "@/integrations/supabase/client";
import { ContentProfile } from "@/lib/profile-utils";

export interface DiagnosticReport {
  executions: number;
  totalSignalsCaptured: number;
  totalSignalsBlocked: number;
  totalSignalsDeduplicated: number;
  sourceHealth: Record<string, {
    successes: number;
    failures: number;
    lastError?: string;
    avgDurationMs: number;
  }>;
  qualityScore: number; // 0-100
}

export class TrendDiagnosticTool {
  /**
   * Simula uma rodada intensiva de capturas para validar estabilidade e quotas.
   */
  public static async runSoakTest(profile: ContentProfile, iterations = 3): Promise<DiagnosticReport> {
    console.log(`[SoakTest] Starting ${iterations} iterations...`);
    const report: DiagnosticReport = {
      executions: 0,
      totalSignalsCaptured: 0,
      totalSignalsBlocked: 0,
      totalSignalsDeduplicated: 0,
      sourceHealth: {},
      qualityScore: 0
    };

    const startAll = Date.now();

    for (let i = 0; i < iterations; i++) {
      console.log(`[SoakTest] Iteration ${i + 1}/${iterations}`);
      const stats = await TrendAutomationService.runWeeklyCapture(profile);
      if (!stats) continue;
      
      report.executions++;
      report.totalSignalsCaptured += stats.signalsCaptured;
      report.totalSignalsBlocked += stats.signalsBlocked;
      report.totalSignalsDeduplicated += stats.signalsDeduplicated;

      stats.sourcesAttempted.forEach(source => {
        if (!report.sourceHealth[source]) {
          report.sourceHealth[source] = { successes: 0, failures: 0, avgDurationMs: 0 };
        }
        
        const failure = stats.failures.find(f => f.source === source);
        if (failure) {
          report.sourceHealth[source].failures++;
          report.sourceHealth[source].lastError = failure.error;
        } else {
          report.sourceHealth[source].successes++;
        }
        
        // Simplistic avg duration tracking (assuming total duration covers all sources)
        if (stats.durationMs) {
          const currentAvg = report.sourceHealth[source].avgDurationMs;
          report.sourceHealth[source].avgDurationMs = (currentAvg + stats.durationMs) / 2;
        }
      });

      // Wait a bit between iterations to simulate real-ish conditions (optional)
      if (i < iterations - 1) await new Promise(r => setTimeout(r, 1000));
    }

    // Calculate quality score based on ratio of captured vs blocked/failed
    const totalAttempts = report.totalSignalsCaptured + report.totalSignalsBlocked;
    const captureRatio = totalAttempts > 0 ? report.totalSignalsCaptured / totalAttempts : 1;
    const successRate = Object.values(report.sourceHealth).reduce((acc, h) => acc + (h.successes / (h.successes + h.failures)), 0) / Object.keys(report.sourceHealth).length;
    
    report.qualityScore = Math.round((captureRatio * 0.4 + successRate * 0.6) * 100);

    console.log("[SoakTest] Finished. Report:", report);
    return report;
  }

  public static async getGlobalAuditSummary() {
    const { data: logs, error } = await supabase
      .from("trend_capture_logs")
      .select("accepted, source, semantic_score, profile_match_score");

    if (error) throw error;

    const summary = {
      total: logs.length,
      accepted: logs.filter(l => l.accepted).length,
      blocked: logs.filter(l => !l.accepted).length,
      avgSemanticScore: logs.reduce((acc, l) => acc + (l.semantic_score || 0), 0) / (logs.length || 1),
      sources: {} as Record<string, number>
    };

    logs.forEach(l => {
      summary.sources[l.source] = (summary.sources[l.source] || 0) + 1;
    });

    return summary;
  }
}