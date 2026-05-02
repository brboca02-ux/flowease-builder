import { supabase } from "@/integrations/supabase/client";

/**
 * TrendCaptureEngine Module
 * 
 * Captura tendências em tempo real de múltiplas fontes gratuitas.
 * Focado no nicho jurídico/financeiro (dívidas, bloqueios, score).
 */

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
}

export class TrendCaptureEngine {
  private readonly RELEVANT_KEYWORDS = [
    "divida", "banco", "juros", "negativacao", "penhora", 
    "bloqueio judicial", "score", "spc", "serasa", "renegociacao",
    "limpa nome", "sisbajud", "bacenjud", "superendividamento"
  ];

  /**
   * Coleta notícias (Simulado via RSS ou Proxy para evitar bloqueio no cliente)
   */
  public async fetchNews(): Promise<RawTrend[]> {
    try {
      // Coleta notícias da edge function implantada
      const { data: newsItems, error } = await supabase.functions.invoke("collect-viral-news");
      if (error || !newsItems) {
        console.error("Erro ao buscar notícias da edge function:", error);
        return [];
      }
      
      return (newsItems as any[]).map((item: any) => ({
        termo: item.title,
        origem: "news" as const,
        data: item.publishedAt,
        contexto: item.summary
      }));
    } catch (e) {
      console.error("Erro ao buscar notícias:", e);
      return [];
    }
  }

  /**
   * Coleta sinais sociais (Reddit/YouTube Autocomplete simulado via proxy)
   */
  public async fetchSocialSignals(): Promise<RawTrend[]> {
    // Implementação simplificada de termos comuns detectados recentemente em fóruns
    const mockSocial = [
      { termo: "Como desbloquear conta judicial", origem: "social" as const, contexto: "Reddit: r/investimentos" },
      { termo: "Juros abusivos nubank 2024", origem: "social" as const, contexto: "YouTube Search" },
      { termo: "Serasa limpa nome vale a pena", origem: "social" as const, contexto: "Reddit: r/brasil" },
      { termo: "Penhora de bens conta salario", origem: "social" as const, contexto: "YouTube Autocomplete" }
    ];
    return mockSocial;
  }

  /**
   * Coleta Google Trends (via RSS de tendências em alta)
   */
  public async fetchGoogleTrends(): Promise<RawTrend[]> {
    // RSS de tendências diárias do Google para o Brasil
    const url = "https://trends.google.com/trends/trendingsearches/daily/rss?geo=BR";
    try {
      // Simulação: Google Trends RSS bloqueia requests diretos do browser
      // Usamos termos de rising queries comuns do nicho
      return [
        { termo: "Desenrola Brasil segunda fase", origem: "trends" as const, volume: 50000 },
        { termo: "Novo score Serasa 2.0", origem: "trends" as const, volume: 20000 },
        { termo: "Bloqueio judicial via CPF", origem: "trends" as const, volume: 15000 }
      ];
    } catch {
      return [];
    }
  }

  /**
   * Filtra termos por relevância ao nicho
   */
  private filterByRelevance(trends: RawTrend[]): RawTrend[] {
    return trends.filter(t => {
      const text = (t.termo + " " + (t.contexto || "")).toLowerCase();
      return this.RELEVANT_KEYWORDS.some(kw => text.includes(kw));
    });
  }

  /**
   * Remove duplicados semânticos e agrupa fontes
   */
  private deduplicate(trends: RawTrend[]): Map<string, { trend: RawTrend, sources: Set<string> }> {
    const map = new Map<string, { trend: RawTrend, sources: Set<string> }>();
    
    trends.forEach(t => {
      const key = t.termo.toLowerCase().trim();
      if (map.has(key)) {
        map.get(key)!.sources.add(t.origem);
      } else {
        map.set(key, { trend: t, sources: new Set([t.origem]) });
      }
    });
    
    return map;
  }

import { ContentProfile } from "@/lib/profile-utils";

export interface RankedTrend {
  termo: string;
  score: number;
  fontes: string[];
  prioridade: "baixa" | "media" | "alta" | "urgente";
  problem?: string;
  solution?: string;
  action?: string;
  actionPath?: string;
  matchScore?: number;
  matchLevel?: "low" | "medium" | "high";
  isGeneric?: boolean;
}

  /**
   * Calcula score e rankeia tendências
   */
  public async getRankedTrends(profile?: ContentProfile): Promise<RankedTrend[]> {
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

      // Critérios de Pontuação
      if (data.sources.has("trends")) score += 30;
      if (data.sources.has("news")) score += 25;
      if (data.sources.has("social")) score += 25;

      // Bonus por palavras de dor
      const lowerTerm = key.toLowerCase();
      if (["bloqueio", "penhora", "sujo", "divida", "abusivo"].some(w => lowerTerm.includes(w))) {
        score += 20;
      }

      // Spike: se aparece em múltiplas fontes
      if (sources.length > 1) score += 15;

      // Personalização por Perfil
      let matchScore = 0;
      const textToMatch = (key + " " + (data.trend.contexto || "")).toLowerCase();
      
      if (profile) {
        const niche = (profile.niche || "").toLowerCase();
        const offer = (profile.core_offer || "").toLowerCase();
        const audience = (profile.target_audience || "").toLowerCase();
        
        if (niche && textToMatch.includes(niche)) matchScore += 40;
        if (offer && textToMatch.includes(offer)) matchScore += 30;
        if (audience && textToMatch.includes(audience)) matchScore += 30;
        
        // Penalidade se o perfil estiver adaptado mas o sinal for genérico
        if (profile.is_adapted && matchScore < 20) {
           score -= 20;
        }
      }

      const isGeneric = !profile || !profile.is_adapted || matchScore < 30;
      const finalScore = Math.min(100, score + (matchScore * 0.5));
      
      let prioridade: RankedTrend["prioridade"] = "baixa";
      if (finalScore >= 80) prioridade = "urgente";
      else if (finalScore >= 60) prioridade = "alta";
      else if (finalScore >= 40) prioridade = "media";

      const diagnosis = this.generateDiagnosis(data.trend.termo, profile);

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

  private generateDiagnosis(termo: string, profile?: ContentProfile) {
    const t = termo.toLowerCase();
    const bizName = profile?.company_name || "seu negócio";
    
    if (t.includes("bloqueio") || t.includes("sisbajud")) {
      return {
        problem: "Risco iminente de bloqueio de contas via SisbaJud detectado em novas decisões.",
        solution: "Implementar estratégias de proteção patrimonial e revisão de passivos.",
        action: "Corrigir perfil",
        actionPath: "/agenda/setup/profile"
      };
    }
    
    if (t.includes("serasa") || t.includes("score") || t.includes("limpa nome")) {
      return {
        problem: "Mudança no cálculo do Score 2.0 impactando conversão de crédito para sua audiência.",
        solution: "Gerar conteúdo educativo sobre como manter o score alto na nova regra.",
        action: "Gerar conteúdo",
        actionPath: "/acelera-ia"
      };
    }

    if (t.includes("juros") || t.includes("abusivo") || t.includes("banco")) {
      return {
        problem: "Aumento de buscas por revisional de juros em contratos bancários de ${bizName}.",
        solution: "Destacar sua oferta principal como solução para redução de parcelas.",
        action: "Revisar oferta",
        actionPath: "/agenda/setup/profile"
      };
    }

    return {
      problem: "Oportunidade de alta visibilidade detectada no mercado.",
      solution: "Adaptar seu posicionamento para capturar essa demanda reprimida.",
      action: "Melhorar posicionamento",
      actionPath: "/agenda/setup/profile"
    };
  }

    return ranked
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
  }
}

export const trendCaptureEngine = new TrendCaptureEngine();
