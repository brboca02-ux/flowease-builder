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

  /**
   * Calcula score e rankeia tendências
   */
  public async getRankedTrends(): Promise<RankedTrend[]> {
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

      let prioridade: RankedTrend["prioridade"] = "baixa";
      if (score >= 80) prioridade = "urgente";
      else if (score >= 60) prioridade = "alta";
      else if (score >= 40) prioridade = "media";

      ranked.push({
        termo: data.trend.termo,
        score,
        fontes: sources,
        prioridade
      });
    });

    return ranked
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
  }
}

export const trendCaptureEngine = new TrendCaptureEngine();
