import { supabase } from "@/integrations/supabase/client";
import { ContentProfile } from "@/lib/profile-utils";

export interface RawTrend {
  termo: string;
  origem: "trends" | "news" | "social";
  volume?: number;
  data?: string;
  contexto?: string;
}

export interface RankedTrend {
  termo: string;
  score: number;
  fontes: string[];
  prioridade: "baixa" | "media" | "alta" | "urgente";
  problem?: string;
  solution?: string;
  impact?: string;
  reason?: string;
  action?: string;
  actionPath?: string;
  matchScore?: number;
  matchLevel?: "low" | "medium" | "high";
  isGeneric?: boolean;
}

export class TrendCaptureEngine {
  private readonly RELEVANT_KEYWORDS = [
    "divida", "banco", "juros", "negativacao", "penhora", 
    "bloqueio judicial", "score", "spc", "serasa", "renegociacao",
    "limpa nome", "sisbajud", "bacenjud", "superendividamento"
  ];

  public async fetchNews(): Promise<RawTrend[]> {
    try {
      const { data: newsItems, error } = await supabase.functions.invoke("collect-viral-news");
      if (error || !newsItems) return [];
      return (newsItems as any[]).map((item: any) => ({
        termo: item.title,
        origem: "news" as const,
        data: item.publishedAt,
        contexto: item.summary
      }));
    } catch { return []; }
  }

  public async fetchSocialSignals(): Promise<RawTrend[]> {
    return [
      { termo: "Como desbloquear conta judicial", origem: "social" as const, contexto: "Reddit: r/investimentos" },
      { termo: "Juros abusivos nubank 2024", origem: "social" as const, contexto: "YouTube Search" },
      { termo: "Serasa limpa nome vale a pena", origem: "social" as const, contexto: "Reddit: r/brasil" },
      { termo: "Penhora de bens conta salario", origem: "social" as const, contexto: "YouTube Autocomplete" }
    ];
  }

  public async fetchGoogleTrends(): Promise<RawTrend[]> {
    return [
      { termo: "Desenrola Brasil segunda fase", origem: "trends" as const, volume: 50000 },
      { termo: "Novo score Serasa 2.0", origem: "trends" as const, volume: 20000 },
      { termo: "Bloqueio judicial via CPF", origem: "trends" as const, volume: 15000 }
    ];
  }

  private filterByRelevance(trends: RawTrend[]): RawTrend[] {
    return trends.filter(t => {
      const text = (t.termo + " " + (t.contexto || "")).toLowerCase();
      return this.RELEVANT_KEYWORDS.some(kw => text.includes(kw));
    });
  }

  private deduplicate(trends: RawTrend[]): Map<string, { trend: RawTrend, sources: Set<string> }> {
    const map = new Map<string, { trend: RawTrend, sources: Set<string> }>();
    trends.forEach(t => {
      const key = t.termo.toLowerCase().trim();
      if (map.has(key)) map.get(key)!.sources.add(t.origem);
      else map.set(key, { trend: t, sources: new Set([t.origem]) });
    });
    return map;
  }

  public async getRankedTrends(profile: ContentProfile | undefined): Promise<RankedTrend[]> {
    const [news, social, gtrends] = await Promise.all([
      this.fetchNews(),
      this.fetchSocialSignals(),
      this.fetchGoogleTrends()
    ]);

    const allTrends = [...news, ...social, ...gtrends];
    const filtered = this.filterByRelevance(allTrends);
    const unique = this.deduplicate(filtered);

    const ranked: RankedTrend[] = [];

    unique.forEach((data, key) => {
      let score = 0;
      const sources = Array.from(data.sources);

      if (data.sources.has("trends")) score += 30;
      if (data.sources.has("news")) score += 25;
      if (data.sources.has("social")) score += 25;

      const lowerTerm = key.toLowerCase();
      if (["bloqueio", "penhora", "sujo", "divida", "abusivo"].some(w => lowerTerm.includes(w))) score += 20;
      if (sources.length > 1) score += 15;

      let matchScore = 0;
      const textToMatch = (key + " " + (data.trend.contexto || "")).toLowerCase();
      
      if (profile) {
        const niche = (profile.niche || "").toLowerCase();
        const offer = (profile.core_offer || "").toLowerCase();
        const audience = (profile.target_audience || "").toLowerCase();
        
        if (niche && textToMatch.includes(niche)) matchScore += 40;
        if (offer && textToMatch.includes(offer)) matchScore += 30;
        if (audience && textToMatch.includes(audience)) matchScore += 30;
        
        if (profile.is_adapted && matchScore < 20) score -= 20;
      }

      const isGeneric = !profile || !profile.is_adapted || matchScore < 30;
      const finalScore = Math.max(0, Math.min(100, score + (matchScore * 0.5)));
      
      let prioridade: RankedTrend["prioridade"] = "baixa";
      if (finalScore >= 80) prioridade = "urgente";
      else if (finalScore >= 60) prioridade = "alta";
      else if (finalScore >= 40) prioridade = "media";

      const diagnosis = this.generateDiagnosis(data.trend.termo, profile, matchScore);

      ranked.push({
        termo: data.trend.termo,
        score: finalScore,
        fontes: sources,
        prioridade,
        ...diagnosis,
        matchScore,
        matchLevel: matchScore > 70 ? "high" : matchScore > 30 ? "medium" : "low",
        isGeneric
      });
    });

    return ranked.sort((a, b) => b.score - a.score).slice(0, 20);
  }

  private generateDiagnosis(termo: string, profile?: ContentProfile, matchScore: number) {
    const t = termo.toLowerCase();
    const bizName = profile?.company_name || "seu negócio";
    const niche = profile?.niche || "seu nicho";
    
    let diagnosis = {
      problem: "Oportunidade de mercado detectada.",
      impact: "Possível aumento na demanda por informações sobre este tema.",
      solution: "Criar conteúdo informativo para atrair novos leads.",
      reason: "Sinal de mercado genérico.",
      action: "Explorar sinal",
      actionPath: "/acelera-ia"
    };

    if (matchScore > 30) {
      diagnosis.reason = `Este sinal combina com seu nicho (${niche}) e oferta atual.`;
    }

    if (t.includes("bloqueio") || t.includes("sisbajud")) {
      diagnosis = {
        ...diagnosis,
        problem: "Risco de bloqueio judicial via SisbaJud em ascensão.",
        impact: `Pode afetar diretamente a liquidez dos seus clientes de ${niche}.`,
        solution: "Gerar alerta de proteção patrimonial preventivo.",
        action: "Gerar alerta",
        actionPath: "/acelera-ia"
      };
    } else if (t.includes("serasa") || t.includes("score")) {
      diagnosis = {
        ...diagnosis,
        problem: "Mudança crítica no cálculo do Score 2.0.",
        impact: "Dificulta o acesso ao crédito para sua audiência alvo.",
        solution: "Oferecer consultoria de recuperação de crédito imediata.",
        action: "Oferecer solução",
        actionPath: "/acelera-ia"
      };
    } else if (t.includes("juros") || t.includes("abusivo")) {
      diagnosis = {
        ...diagnosis,
        problem: "Detecção de abusividade sistemática em contratos bancários recentes.",
        impact: `Oportunidade de alta conversão para sua oferta de ${profile?.core_offer || "revisional"}.`,
        solution: "Publicar comparativo de taxas para atrair interessados.",
        action: "Ver detalhes",
        actionPath: "/acelera-ia"
      };
    }

    return diagnosis;
  }
}

export const trendCaptureEngine = new TrendCaptureEngine();
