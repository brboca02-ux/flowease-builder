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
  urgency: "baixa" | "media" | "alta" | "imediata";
  reasons: string[];
  recommendedFormat: "reels" | "carrossel" | "story" | "post_estatico";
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
  private readonly URGENCY_KEYWORDS = ["hoje", "urgente", "bloqueio", "alerta", "decisao", "justica", "stj", "stf"];
  private readonly PAIN_KEYWORDS = ["conta bloqueada", "nome sujo", "divida", "banco", "serasa", "penhora", "spc", "financiamento"];

  public calculateViralScore(news: RawNews): { score: number; reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];
    const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
    
    if (this.PAIN_KEYWORDS.some(kw => fullText.includes(kw))) { score += 30; reasons.push("Dor direta do consumidor"); }
    if (this.URGENCY_KEYWORDS.some(kw => fullText.includes(kw))) { score += 25; reasons.push("Gatilho de urgência detectado"); }
    
    // Recent news bonus
    if (news.publishedAt) {
      const hours = (Date.now() - new Date(news.publishedAt).getTime()) / (1000 * 3600);
      if (hours < 24) { score += 20; reasons.push("Notícia ultra-recente (<24h)"); }
    }
    
    return { score: Math.min(100, score), reasons };
  }

  public recommendFormat(news: RawNews, viralScore: number): "reels" | "carrossel" | "story" | "post_estatico" {
    if (viralScore >= 85) return "reels";
    if (viralScore >= 65) return "carrossel";
    return "post_estatico";
  }

  public rankViralNews(newsList: RawNews[], profile: ContentProfile | undefined): ViralAnalysis[] {
    const analyzed = newsList.map(news => {
      const { score, reasons } = this.calculateViralScore(news);
      let finalScore = score;
      
      let matchScore = 0;
      const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
      
      if (profile) {
        const niche = (profile.niche || "").toLowerCase();
        const offer = (profile.core_offer || "").toLowerCase();
        
        if (niche && fullText.includes(niche)) matchScore += 55;
        if (offer && fullText.includes(offer)) matchScore += 35;
        
        // Match Score bonus for confirmed fields
        if (profile.confirmed_fields?.includes('niche')) matchScore += 10;
        
        if (profile.is_adapted && matchScore < 20) finalScore -= 40;
      }
      
      finalScore = Math.max(0, Math.min(100, finalScore + (matchScore * 0.5)));
      const viralLevel = finalScore >= 85 ? "explosivo" : finalScore >= 65 ? "alto" : "medio" as any;
      const urgency = finalScore >= 80 ? "imediata" : finalScore >= 60 ? "alta" : "media";
      
      const diagnosis = this.generateDiagnosis(news, matchScore, profile);

      const item: ViralAnalysis = {
        id: news.id,
        title: news.title,
        url: news.url,
        source: news.source,
        viralScore: finalScore,
        viralLevel,
        urgency,
        reasons,
        recommendedFormat: this.recommendFormat(news, finalScore),
        contentAngle: "Como este evento impacta seu bolso?",
        hookSuggestions: ["Atenção a esta mudança!", "O que os bancos não querem que você saiba."],
        saturated: false,
        ...diagnosis,
        matchScore,
        matchLevel: (matchScore > 75 ? "high" : matchScore > 40 ? "medium" : "low") as any,
        isGeneric: !profile || !profile.is_adapted || matchScore < 40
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
      problem: "Notícia de alto impacto circulando no mercado jurídico-financeiro.",
      impact: "Pode gerar dúvidas e insegurança na sua base de seguidores.",
      solution: "Ser o primeiro a explicar tecnicamente o impacto para manter a autoridade.",
      reason: "Notícia com alto engajamento orgânico detectada.",
      action: "Comentar Notícia",
      actionPath: "/acelera-ia"
    };

    if (matchScore > 40) {
      diagnosis.reason = `Esta notícia é um match direto com sua expertise em ${niche}.`;
    }

    if (t.includes("banco") || t.includes("justiça") || t.includes("stj") || t.includes("stf")) {
      diagnosis = {
        ...diagnosis,
        problem: "Nova jurisprudência ou decisão de corte superior mudando as regras do jogo.",
        impact: `Alta chance de leads de ${niche} buscarem revisão imediata baseada neste fato.`,
        solution: "Gerar um post 'O que muda agora' com CTA para sua análise técnica.",
        action: "Gerar Explicação",
        actionPath: "/acelera-ia"
      };
    } else if (t.includes("fraude") || t.includes("golpe")) {
       diagnosis = {
        ...diagnosis,
        problem: "Crescimento de golpes focados no seu público alvo.",
        impact: "Gera pânico, mas também oportunidade de oferecer serviços de compliance ou defesa.",
        solution: "Fazer um alerta 'Cuidado: Novo Golpe' para atrair atenção massiva.",
        action: "Criar Alerta",
        actionPath: "/acelera-ia"
      };
    }

    return diagnosis;
  }
}

export const viralNewsDetector = new ViralNewsDetector();
