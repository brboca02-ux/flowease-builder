import { ContentProfile } from "@/lib/profile-utils";

export interface RawNews {
  id: string;
  title: string;
  summary?: string;
  url: string;
  source: string;
  publishedAt?: string;
  tags?: string[];
}

export interface ViralAnalysis {
  id: string;
  title: string;
  url: string;
  source: string;
  viralScore: number;
  viralLevel: "baixo" | "medio" | "alto" | "explosivo";
  reasons: string[];
  recommendedFormat: "reels" | "carrossel" | "story" | "post_estatico";
  urgency: "baixa" | "media" | "alta";
  contentAngle: string;
  hookSuggestions: string[];
  saturated: boolean;
  saturationReason?: string;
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

export class ViralNewsDetector {
  private readonly URGENCY_KEYWORDS = ["hoje", "urgente", "bloqueio", "alerta", "decisao", "justica"];
  private readonly PAIN_KEYWORDS = ["conta bloqueada", "nome sujo", "divida", "banco", "serasa", "penhora"];

  public calculateViralScore(news: RawNews): { score: number; reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];
    const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
    if (this.PAIN_KEYWORDS.some(kw => fullText.includes(kw))) { score += 25; reasons.push("Dor direta do consumidor"); }
    if (this.URGENCY_KEYWORDS.some(kw => fullText.includes(kw))) { score += 20; reasons.push("Urgência detectada"); }
    return { score: Math.min(100, score), reasons };
  }

  public recommendFormat(news: RawNews, viralScore: number): "reels" | "carrossel" | "story" | "post_estatico" {
    if (viralScore >= 85) return "reels";
    return "carrossel";
  }

  public generateContentAngle(news: RawNews): string {
    return "Como isso afeta seu bolso hoje?";
  }

  public generateHookSuggestions(news: RawNews): string[] {
    return ["Você viu isso?", "Cuidado com sua conta bancária."];
  }

  public detectSaturation(news: RawNews, newsList: RawNews[]): { saturated: boolean; saturationReason?: string; penalty: number } {
    return { saturated: false, penalty: 0 };
  }

  public rankViralNews(newsList: RawNews[], profile: ContentProfile | undefined): ViralAnalysis[] {
    const analyzed = newsList.map(news => {
      const { score, reasons } = this.calculateViralScore(news);
      const { saturated, saturationReason, penalty } = this.detectSaturation(news, newsList);
      let finalScore = Math.max(0, score - penalty);
      
      let matchScore = 0;
      const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
      if (profile) {
        const niche = (profile.niche || "").toLowerCase();
        if (niche && fullText.includes(niche)) matchScore += 50;
        if (profile.is_adapted && matchScore < 15) finalScore -= 30;
      }
      
      finalScore = Math.max(0, Math.min(100, finalScore + (matchScore * 0.4)));
      const viralLevel = finalScore >= 85 ? "explosivo" : finalScore >= 65 ? "alto" : "medio" as any;
      const diagnosis = this.generateDiagnosis(news, matchScore, profile);

      const item: ViralAnalysis = {
        id: news.id,
        title: news.title,
        url: news.url,
        source: news.source,
        viralScore: finalScore,
        viralLevel,
        reasons,
        recommendedFormat: this.recommendFormat(news, finalScore),
        urgency: finalScore >= 70 ? "alta" : "media",
        contentAngle: this.generateContentAngle(news),
        hookSuggestions: this.generateHookSuggestions(news),
        saturated,
        saturationReason,
        ...diagnosis,
        matchScore,
        matchLevel: (matchScore > 70 ? "high" : matchScore > 30 ? "medium" : "low") as any,
        isGeneric: !profile || !profile.is_adapted || matchScore < 30
      };
      return item;
    });

    return analyzed.filter(item => item.viralScore >= 40).sort((a, b) => b.viralScore - a.viralScore).slice(0, 10);
  }

  private generateDiagnosis(news: RawNews, matchScore: number, profile?: ContentProfile) {
    const t = news.title.toLowerCase();
    const niche = profile?.niche || "seu nicho";
    const bizName = profile?.company_name || "seu negócio";

    let diagnosis = {
      problem: "Assunto viral detectado nas redes.",
      impact: "Alta probabilidade de curiosidade por parte da sua audiência.",
      solution: "Aproveitar o timing para gerar autoridade no tema.",
      reason: "Notícia em alta no mercado geral.",
      action: "Gerar post viral",
      actionPath: "/acelera-ia"
    };

    if (matchScore > 30) {
      diagnosis.reason = `Esta notícia é altamente relevante para seu nicho de ${niche}.`;
    }

    if (t.includes("banco") || t.includes("justiça") || t.includes("stj")) {
      diagnosis = {
        ...diagnosis,
        problem: "Mudança jurídica impactando grandes bancos.",
        impact: `Seus leads de ${niche} podem economizar milhares de reais com essa notícia.`,
        solution: "Explicar como aplicar essa decisão em contratos vigentes.",
        action: "Explicar agora",
        actionPath: "/acelera-ia"
      };
    }

    return diagnosis;
  }
}

export const viralNewsDetector = new ViralNewsDetector();
