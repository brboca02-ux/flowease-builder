import { ContentProfile } from "@/lib/profile-utils";

/**
 * ViralNewsDetector Module
 * 
 * Especialista em identificar notícias com alto potencial de viralização para o nicho jurídico + financeiro.
 * Focado em dor do consumidor, urgência e novidade.
 */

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
  action?: string;
  actionPath?: string;
  matchScore?: number;
  matchLevel?: "low" | "medium" | "high";
  isGeneric?: boolean;
}

export class ViralNewsDetector {
  private readonly URGENCY_KEYWORDS = [
    "hoje", "urgente", "prazo", "bloqueio", "risco", "alerta", 
    "cuidado", "decisao", "nova regra", "mudanca", "justica", "stj", "stf"
  ];

  private readonly PAIN_KEYWORDS = [
    "conta bloqueada", "nome sujo", "divida", "banco", "cartao", "financiamento",
    "score", "serasa", "spc", "penhora", "cobranca", "juros", "inadimplencia",
    "superendividamento", "limpa nome", "protesto"
  ];

  private readonly MONEY_KEYWORDS = [
    "valor", "multa", "indenizacao", "divida", "credito", "juros", 
    "emprestimo", "financiamento", "renegociar", "poupanca", "fgts"
  ];

  private readonly CONTENT_KEYWORDS = [
    "entenda", "veja", "saiba", "como", "por que", "o que muda", "passo a passo"
  ];

  private readonly CONTROVERSY_KEYWORDS = [
    "banco", "governo", "cobranca abusiva", "decisao judicial", "consumidor",
    "fraude", "golpe", "negativacao indevida", "ilegal", "abusivo"
  ];

  /**
   * Calcula o Viral Score de 0 a 100 baseado em múltiplos critérios.
   */
  public calculateViralScore(news: RawNews): { score: number; reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];
    const fullText = (news.title + " " + (news.summary || "")).toLowerCase();

    // 1. DOR DIRETA DO CONSUMIDOR (+25)
    if (this.PAIN_KEYWORDS.some(kw => fullText.includes(kw))) {
      score += 25;
      reasons.push("Contém dor direta do consumidor (dívida, bloqueio, nome sujo)");
    }

    // 2. URGÊNCIA (+20)
    if (this.URGENCY_KEYWORDS.some(kw => fullText.includes(kw))) {
      score += 20;
      reasons.push("Termos de urgência ou alerta detectados");
    }

    // 3. NOVIDADE (+20)
    if (news.publishedAt) {
      const pubDate = new Date(news.publishedAt);
      const now = new Date();
      const diffHours = (now.getTime() - pubDate.getTime()) / (1000 * 60 * 60);

      if (diffHours <= 24) {
        score += 20;
        reasons.push("Publicada nas últimas 24h");
      } else if (diffHours <= 72) {
        score += 12;
        reasons.push("Publicada nos últimos 3 dias");
      } else if (diffHours <= 168) {
        score += 5;
        reasons.push("Publicada na última semana");
      }
    }

    // 4. POTENCIAL DE POLÊMICA (+15)
    if (this.CONTROVERSY_KEYWORDS.some(kw => fullText.includes(kw))) {
      score += 15;
      reasons.push("Potencial de polêmica ou indignação (bancos, decisões judiciais)");
    }

    // 5. FACILIDADE DE VIRAR CONTEÚDO (+10)
    if (this.CONTENT_KEYWORDS.some(kw => fullText.includes(kw))) {
      score += 10;
      reasons.push("Título permite explicação simples e educativa");
    }

    // 6. PROXIMIDADE COM DINHEIRO (+10)
    if (this.MONEY_KEYWORDS.some(kw => fullText.includes(kw))) {
      score += 10;
      reasons.push("Envolve valores financeiros diretamente");
    }

    return { score: Math.min(100, score), reasons };
  }

  /**
   * Recomenda o formato ideal para o Instagram.
   */
  public recommendFormat(news: RawNews, viralScore: number): "reels" | "carrossel" | "story" | "post_estatico" {
    if (viralScore >= 85) return "reels";
    
    const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
    const isExplanatory = ["como", "entenda", "por que", "decisao", "regra"].some(kw => fullText.includes(kw));
    
    if (isExplanatory) return "carrossel";
    if (viralScore >= 65 || ["alerta", "urgente", "hoje"].some(kw => fullText.includes(kw))) return "story";
    
    return "post_estatico";
  }

  /**
   * Gera um ângulo de conteúdo estratégico.
   */
  public generateContentAngle(news: RawNews): string {
    const title = news.title.toLowerCase();
    
    if (title.includes("divida") || title.includes("endividado")) return "O que isso muda para quem está endividado?";
    if (title.includes("decisao") || title.includes("justica")) return "Como essa decisão pode afetar consumidores?";
    if (title.includes("serasa") || title.includes("spc") || title.includes("nome sujo")) return "Cuidado: isso pode impactar seu nome no Serasa";
    if (title.includes("renegociar") || title.includes("acordo")) return "Entenda o risco antes de renegociar sua dívida";
    if (title.includes("banco") || title.includes("juros")) return "Nova oportunidade para quem tem dívida bancária";
    
    return "Entenda como esta notícia impacta seu bolso hoje";
  }

  /**
   * Gera 5 ganchos curtos para Instagram.
   */
  public generateHookSuggestions(news: RawNews): string[] {
    const hooks: string[] = [];
    const title = news.title.toLowerCase();

    if (title.includes("serasa") || title.includes("spc")) {
      hooks.push("Seu nome está no Serasa? Essa notícia pode te interessar.");
    } else {
      hooks.push("Seu nome está em risco? Veja o que saiu agora.");
    }

    if (title.includes("bloqueio") || title.includes("conta")) {
      hooks.push("Conta bloqueada? Entenda o que pode estar acontecendo.");
    } else {
      hooks.push("Risco de bloqueio judicial: saiba como se proteger.");
    }

    if (title.includes("divida") || title.includes("banco")) {
      hooks.push("Dívida bancária: veja o que mudou e como se proteger.");
      hooks.push("Cuidado antes de aceitar qualquer acordo com banco.");
    } else {
      hooks.push("Nova regra de cobrança: o que você precisa saber.");
      hooks.push("Não pague nada sem antes ler isso aqui.");
    }

    if (title.includes("juros")) {
      hooks.push("Juros altos no contrato? Entenda seus direitos.");
    } else {
      hooks.push("Parem de cobrar juros abusivos de você. Veja como.");
    }

    return hooks.slice(0, 5);
  }

  /**
   * Detecta se a notícia já está saturada ou muito antiga.
   */
  public detectSaturation(news: RawNews, newsList: RawNews[]): { saturated: boolean; saturationReason?: string; penalty: number } {
    let penalty = 0;
    let saturationReason = "";

    // 1. Saturação por similaridade (títulos parecidos em muitas fontes)
    const similarNews = newsList.filter(n => {
      if (n.id === news.id) return false;
      const t1 = news.title.toLowerCase();
      const t2 = n.title.toLowerCase();
      // Verificação simples de sobreposição de palavras
      const words1 = t1.split(" ").filter(w => w.length > 3);
      const overlap = words1.filter(w => t2.includes(w)).length;
      return overlap / words1.length > 0.6;
    });

    if (similarNews.length >= 5) {
      penalty += 15;
      saturationReason = "Notícia já está em muitas fontes diferentes";
    }

    // 2. Saturação por tempo
    if (news.publishedAt) {
      const pubDate = new Date(news.publishedAt);
      const diffDays = (new Date().getTime() - pubDate.getTime()) / (1000 * 60 * 60 * 24);
      if (diffDays > 7) {
        penalty += 20;
        saturationReason = (saturationReason ? saturationReason + " | " : "") + "Publicada há mais de 7 dias";
      }
    }

    // 3. Assunto genérico sem dor direta
    const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
    if (!this.PAIN_KEYWORDS.some(kw => fullText.includes(kw))) {
      penalty += 10;
    }

    return { 
      saturated: penalty >= 25, 
      saturationReason: saturationReason || undefined,
      penalty 
    };
  }

  /**
   * Ordena e filtra as notícias pelo potencial viral.
   */
  public rankViralNews(newsList: RawNews[], profile?: ContentProfile): ViralAnalysis[] {
    const analyzed = newsList.map(news => {
      const { score, reasons } = this.calculateViralScore(news);
      const { saturated, saturationReason, penalty } = this.detectSaturation(news, newsList);
      
      let finalScore = Math.max(0, score - penalty);
      
      // Personalização por Perfil
      let matchScore = 0;
      const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
      
      if (profile) {
        const niche = (profile.niche || "").toLowerCase();
        const offer = (profile.core_offer || "").toLowerCase();
        
        if (niche && fullText.includes(niche)) matchScore += 50;
        if (offer && fullText.includes(offer)) matchScore += 30;
        
        if (profile.is_adapted && matchScore < 15) {
           finalScore -= 30;
        }
      }
      
      finalScore = Math.max(0, Math.min(100, finalScore + (matchScore * 0.4)));

      let viralLevel: ViralAnalysis["viralLevel"] = "baixo";
      if (finalScore >= 85) viralLevel = "explosivo";
      else if (finalScore >= 65) viralLevel = "alto";
      else if (finalScore >= 40) viralLevel = "medio";

      const urgency: ViralAnalysis["urgency"] = finalScore >= 70 ? "alta" : finalScore >= 40 ? "media" : "baixa";
      
      const isGeneric = !profile || !profile.is_adapted || matchScore < 30;
      const diagnosis = this.generateDiagnosis(news, profile);

      const item: ViralAnalysis = {
        id: news.id,
        title: news.title,
        url: news.url,
        source: news.source,
        viralScore: finalScore,
        viralLevel,
        reasons,
        recommendedFormat: this.recommendFormat(news, finalScore),
        urgency,
        contentAngle: this.generateContentAngle(news),
        hookSuggestions: this.generateHookSuggestions(news),
        saturated,
        saturationReason,
        ...diagnosis,
        matchScore,
        matchLevel: (matchScore > 70 ? "high" : matchScore > 30 ? "medium" : "low") as ViralAnalysis["matchLevel"],
        isGeneric
      };
      return item;
    });

    return analyzed
      .filter(item => item.viralScore >= 40)
      .sort((a, b) => b.viralScore - a.viralScore)
      .slice(0, 10);
  }

  private generateDiagnosis(news: RawNews, profile?: ContentProfile) {
    const t = news.title.toLowerCase();
    const bizName = profile?.company_name || "seu negócio";
    
    if (t.includes("banco") || t.includes("justiça") || t.includes("stj")) {
      return {
        problem: "Nova decisão judicial cria jurisprudência favorável a clientes de bancos.",
        solution: "Informar sua audiência sobre como usar esse precedente para anular cobranças.",
        action: "Gerar Post",
        actionPath: "/acelera-ia"
      };
    }

    return {
      problem: "Assunto em alta no nicho com grande volume de buscas nas últimas horas.",
      solution: `Conectar esta notícia aos serviços de ${bizName} para atrair novos leads.`,
      action: "Gerar agora",
      actionPath: "/acelera-ia"
    };
  }
}

export const viralNewsDetector = new ViralNewsDetector();
