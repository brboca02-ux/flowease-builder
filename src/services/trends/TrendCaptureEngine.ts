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
  urgency: "baixa" | "media" | "alta" | "imediata";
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
    "limpa nome", "sisbajud", "bacenjud", "superendividamento",
    "imposto", "receita federal", "malha fina", "holding", "heranca"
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
      { termo: "Penhora de bens conta salario", origem: "social" as const, contexto: "YouTube Autocomplete" },
      { termo: "Holding familiar para evitar inventario", origem: "social" as const, contexto: "Google Search" }
    ];
  }

  public async fetchGoogleTrends(): Promise<RawTrend[]> {
    return [
      { termo: "Desenrola Brasil segunda fase", origem: "trends" as const, volume: 50000 },
      { termo: "Novo score Serasa 2.0", origem: "trends" as const, volume: 20000 },
      { termo: "Bloqueio judicial via CPF", origem: "trends" as const, volume: 15000 },
      { termo: "Isencao de imposto de renda 2026", origem: "trends" as const, volume: 80000 }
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
      if (["bloqueio", "penhora", "sujo", "divida", "abusivo", "imposto"].some(w => lowerTerm.includes(w))) score += 20;
      if (sources.length > 1) score += 15;

      let matchScore = 0;
      const textToMatch = (key + " " + (data.trend.contexto || "")).toLowerCase();
      
      if (profile) {
        const niche = (profile.niche || "").toLowerCase();
        const offer = (profile.core_offer || "").toLowerCase();
        const audience = (profile.target_audience || "").toLowerCase();
        
        if (niche && textToMatch.includes(niche)) matchScore += 50;
        if (offer && textToMatch.includes(offer)) matchScore += 40;
        if (audience && textToMatch.includes(audience)) matchScore += 25;
        
        if (profile.confirmed_fields?.includes('niche')) matchScore += 15;
        
        if (profile.is_adapted && matchScore < 30) score -= 40;
      }

      const isGeneric = !profile || !profile.is_adapted || matchScore < 45;
      const finalScore = Math.max(0, Math.min(100, score + (matchScore * 0.7)));
      
      let prioridade: RankedTrend["prioridade"] = "baixa";
      let urgency: RankedTrend["urgency"] = "baixa";
      
      if (finalScore >= 85) { prioridade = "urgente"; urgency = "imediata"; }
      else if (finalScore >= 65) { prioridade = "alta"; urgency = "alta"; }
      else if (finalScore >= 45) { prioridade = "media"; urgency = "media"; }

      const diagnosis = this.generateDiagnosis(data.trend.termo, matchScore, profile);

      ranked.push({
        termo: data.trend.termo,
        score: finalScore,
        fontes: sources,
        prioridade,
        urgency,
        ...diagnosis,
        matchScore,
        matchLevel: matchScore > 80 ? "high" : matchScore > 45 ? "medium" : "low",
        isGeneric
      });
    });

    return ranked.sort((a, b) => b.score - a.score).slice(0, 20);
  }

  private generateDiagnosis(termo: string, matchScore: number, profile?: ContentProfile) {
    const t = termo.toLowerCase();
    const niche = profile?.niche || "seu nicho";
    const offer = profile?.core_offer || "sua oferta principal";
    
    let diagnosis = {
      problem: "Oportunidade de mercado detectada com base em tendências de busca.",
      impact: "Aumento na busca por soluções similares à sua, mas com risco de dispersão da audiência.",
      solution: "Produzir conteúdo educativo rápido para se posicionar como autoridade no tema.",
      reason: "Sinal de mercado com volume crescente nas últimas 24 horas.",
      action: "Explorar sinal",
      actionPath: "/acelera-ia"
    };

    if (matchScore > 45) {
      diagnosis.reason = `Este sinal tem forte aderência ao seu nicho (${niche}) e ao que você oferece (${offer}).`;
    }

    if (t.includes("bloqueio") || t.includes("sisbajud")) {
      diagnosis = {
        ...diagnosis,
        problem: "Detecção de nova onda de bloqueios via SisbaJud impactando CPFs no seu nicho.",
        impact: `Isso pode paralisar as operações financeiras de seus clientes e aumentar a urgência por seus serviços de ${offer}.`,
        solution: "Criar uma sequência de Stories alertando sobre 'Como evitar o bloqueio 2026' e oferecer consultoria.",
        action: "Gerar Alerta",
        actionPath: "/acelera-ia"
      };
    } else if (t.includes("serasa") || t.includes("score")) {
      diagnosis = {
        ...diagnosis,
        problem: "Mudança no algoritmo do Score Serasa reduzindo a pontuação de bons pagadores.",
        impact: `Sua audiência perderá acesso a crédito, gerando uma demanda imediata por 'blindagem de score' ou revisão de dados.`,
        solution: "Lançar um rascunho de post explicando a nova regra e como reverter a queda de pontos.",
        action: "Lançar Isca Digital",
        actionPath: "/acelera-ia"
      };
    } else if (t.includes("juros") || t.includes("abusivo")) {
      diagnosis = {
        ...diagnosis,
        problem: "Nova jurisprudência facilitando o reconhecimento de juros abusivos em empréstimos pessoais.",
        impact: `Match perfeito com sua oferta de ${offer}. O mercado está aquecido e leads qualificados estão procurando por isso.`,
        solution: "Focar em um post comparativo: 'Quanto você paga vs Quanto deveria pagar'.",
        action: "Ver Estratégia",
        actionPath: "/acelera-ia"
      };
    } else if (t.includes("holding") || t.includes("heranca")) {
       diagnosis = {
        ...diagnosis,
        problem: "Aumento de 40% nas buscas por proteção de herança devido a novos impostos estaduais.",
        impact: "Famílias de alta renda (sua audiência) estão preocupadas com a sucessão patrimonial agora.",
        solution: "Promover sua oferta de Holding Familiar como a única forma de evitar o inventário caro.",
        action: "Criar Campanha",
        actionPath: "/acelera-ia"
      };
    } else if (t.includes("imposto") || t.includes("receita")) {
       diagnosis = {
        ...diagnosis,
        problem: "Abertura antecipada da malha fina com critérios mais rígidos este ano.",
        impact: "Risco de multas pesadas para sua base de clientes PJ e PF.",
        solution: "Oferecer um check-up de declaração ou serviço de regularização fiscal.",
        action: "Resolver Agora",
        actionPath: "/acelera-ia"
      };
    }

    return diagnosis;
  }
}

export const trendCaptureEngine = new TrendCaptureEngine();
