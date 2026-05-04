  import { ContentProfile } from "@/lib/profile-utils";
  import { buildGenerationContext, GenerationContext } from "@/lib/generation-context";
 import { SemanticGovernance, CoverageReport } from "../trends/SemanticGovernance";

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
   urgency: "baixa" | "media" | "alta" | "imediata" | "instantanea";
   urgencyScore?: number;
   impactLevel?: "operacional" | "estrategico" | "financeiro" | "reputacional";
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
   semanticCoverage?: CoverageReport;
   matchedTerms?: string[];
   contextReliability?: "high" | "low";
}

 export class ViralNewsDetector {
   private get urgencyKeywords() { return ["hoje", "urgente", "bloqueio", "alerta", "decisao", "justica", "stj", "stf", "receita", "federal"]; }
   private get painKeywords() { return SemanticGovernance.getAllKeywords(); }

  public calculateViralScore(news: RawNews): { score: number; reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];
    const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
    
     if (this.painKeywords.some(kw => fullText.includes(kw))) { score += 35; reasons.push("Dor direta do consumidor"); }
     if (this.urgencyKeywords.some(kw => fullText.includes(kw))) { score += 25; reasons.push("Gatilho de urgência detectado"); }
    
    if (news.publishedAt) {
      const hours = (Date.now() - new Date(news.publishedAt).getTime()) / (1000 * 3600);
      if (hours < 12) { score += 30; reasons.push("Notícia de última hora (<12h)"); }
      else if (hours < 24) { score += 15; reasons.push("Notícia ultra-recente (<24h)"); }
    }
    
    return { score: Math.min(100, score), reasons };
  }

  public recommendFormat(news: RawNews, viralScore: number): "reels" | "carrossel" | "story" | "post_estatico" {
    if (viralScore >= 85) return "reels";
    if (viralScore >= 65) return "carrossel";
    return "post_estatico";
  }

    public rankViralNews(newsList: RawNews[], profile: ContentProfile | undefined): ViralAnalysis[] {
      const ctx = buildGenerationContext(profile);
      const coverage = SemanticGovernance.calculateCoverage(ctx);
      
      const userExclusions = ctx.excluded_keywords || [];
       const globalExcluded = [
         "serasa", "spc", "score de crédito", "nome limpo", 
         "recuperação de crédito", "renegociação de dívida", "quitação de dívida", 
         "reabilitação de crédito", "sisbajud", "bloqueio judicial", "penhora", 
         "malha fina", "receita federal", "holding familiar", "direito bancário", 
         "superendividamento", "negativação", "cobrança judicial", "juros abusivos", 
         "execução fiscal", "limpar nome", "score baixo", "dívida bancária"
       ];
      const allExclusions = Array.from(new Set([...globalExcluded, ...userExclusions]));
     
     const analyzed = newsList.map(news => {
      const { score, reasons } = this.calculateViralScore(news);
      let finalScore = score;
      
      let matchScore = 0;
      const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
      
      // Block contamination
      const isBlocked = allExclusions.some(term => fullText.includes(term.toLowerCase()));
      if (isBlocked && (ctx.niche.includes("marketing") || ctx.niche.includes("presença digital"))) {
        finalScore = -100;
      }
      
       if (profile) {
          const niche = (profile.niche || "").toLowerCase();
          const offer = (profile.core_offer || "").toLowerCase();
          const tone = (profile.communication_tone || "").toLowerCase();
          const isNicheConfirmed = profile.confirmed_fields?.includes('niche');
          const isOfferConfirmed = profile.confirmed_fields?.includes('core_offer');
          
          if (niche && fullText.includes(niche)) matchScore += isNicheConfirmed ? 60 : 30;
          if (offer && fullText.includes(offer)) matchScore += isOfferConfirmed ? 30 : 15;
          if (tone && fullText.includes(tone)) matchScore += 5;
          
          if (isNicheConfirmed) matchScore += 10;
          
          const monitoredMatches = ctx.monitored_keywords.filter(kw => fullText.includes(kw.toLowerCase()));
          matchScore += monitoredMatches.length * 25;

          // Penalize news outside niche for confirmed profiles, unless it has high urgency/pain markers
          const hasUrgency = this.urgencyKeywords.some(kw => fullText.includes(kw));
          if (profile.is_adapted && matchScore < 25 && !hasUrgency) {
            finalScore -= 120; // Force non-relevant news to bottom
          }
        }
      
       finalScore = Math.max(0, Math.min(100, finalScore + (matchScore * 0.6)));
       const viralLevel = finalScore >= 90 ? "explosivo" : finalScore >= 70 ? "alto" : "medio" as any;
       const urgency = finalScore >= 85 ? "instantanea" : finalScore >= 70 ? "imediata" : finalScore >= 50 ? "alta" : "media";
       
        const matchedTerms = SemanticGovernance.getExplainability(fullText, ctx);
        const diagnosis = this.generateDiagnosis(news, matchScore, ctx, reasons, coverage);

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
         matchLevel: (matchScore > 80 ? "high" : matchScore > 40 ? "medium" : "low") as any,
         isGeneric: !profile || !profile.is_adapted || matchScore < 45,
         semanticCoverage: coverage,
         matchedTerms,
         contextReliability: coverage.status === "strong" ? "high" : "low"
      };
      return item;
    });

    return analyzed.filter(item => item.viralScore >= 40).sort((a, b) => b.viralScore - a.viralScore).slice(0, 10);
  }

    private generateDiagnosis(
      news: RawNews, 
      matchScore: number, 
      ctx: GenerationContext, 
      reasons?: string[],
      coverage?: CoverageReport
    ): {
     problem: string;
     impact: string;
     impactLevel: "operacional" | "estrategico" | "financeiro" | "reputacional";
     solution: string;
     reason: string;
     action: string;
     actionPath: string;
     urgencyScore: number;
   } {
      const t = news.title.toLowerCase();
      const niche = ctx.niche;
      const bizName = ctx.company_name;
      const offer = ctx.core_offer;
      const isProfileStrong = ctx.is_adapted;
 
     let currentProblem = "Notícia de alto impacto circulando no mercado jurídico-financeiro agora.";
     let currentImpact = "Pode gerar insegurança na sua base de clientes, mas também curiosidade em novos leads.";
     let currentImpactLevel: "operacional" | "estrategico" | "financeiro" | "reputacional" = "estrategico";
     let currentSolution = "Ser o primeiro do seu nicho a explicar tecnicamente o impacto desta notícia.";
     let currentReason = "Notícia com alto engajamento orgânico detectada pelo sistema.";
     let currentAction = "Comentar Notícia";
     let currentActionPath = "/acelera-ia/noticia";
     let currentUrgencyScore = 40;
 
      if (matchScore > 45) {
        currentReason = isProfileStrong
          ? `Esta notícia é um match direto com sua expertise em ${niche}.`
          : `Notícia identificada como relevante para ${niche}. Confirme sua oferta para diagnósticos mais precisos.`;
        currentUrgencyScore = isProfileStrong ? 70 : 55;
      }
 
     if (t.includes("banco") || t.includes("justiça") || t.includes("stj") || t.includes("stf")) {
       currentProblem = "Mudança súbita na jurisprudência das cortes superiores sobre contratos bancários.";
       currentImpact = `Risco de perda de autoridade se você não se posicionar. Sua oferta de ${offer} resolve exatamente a dor gerada por essa decisão.`;
       currentImpactLevel = "reputacional";
       currentSolution = "Gerar um carrossel de 'Análise de Especialista' desmistificando a decisão para seus seguidores.";
       currentAction = "Gerar Análise IA";
       currentActionPath = `/acelera-ia/gerar?type=analise&ref=${news.id}`;
       currentUrgencyScore = 85;
     } else if (t.includes("fraude") || t.includes("golpe") || t.includes("clonagem")) {
       currentProblem = "Novo método de fraude financeira escalando contra clientes de ${niche}.";
       currentImpact = "Aumento iminente de prejuízos financeiros para sua audiência alvo.";
       currentImpactLevel = "financeiro";
       currentSolution = "Publicar Story de Alerta com 'Tutorial de Segurança' e CTA para sua consultoria preventiva.";
       currentAction = "Lançar Alerta de Segurança";
       currentActionPath = "/acelera-ia/gerar?template=alerta-fraude";
       currentUrgencyScore = 95;
     } else if (t.includes("taxa") || t.includes("juros") || t.includes("bc") || t.includes("copom")) {
       currentProblem = "Ajuste na taxa básica de juros reaquecendo o mercado de crédito imobiliário/veicular.";
       currentImpact = "Janela de oportunidade para renegociações de alto ticket vinculadas a ${offer}.";
       currentImpactLevel = "financeiro";
       currentSolution = "Criar rascunho de Reels: 'Por que renegociar HOJE é 20% mais barato'.";
       currentAction = "Ver Roteiro de Reels";
       currentActionPath = "/acelera-ia/roteiro?focus=taxa-juros";
       currentUrgencyScore = 75;
     }
 
         if (!isProfileStrong) {
           currentProblem = "[Genérico] " + currentProblem;
           currentReason = "Dica: Confirme seu perfil para tornar este diagnóstico mais cirúrgico.";
           currentAction = "Ajustar Perfil";
           currentActionPath = "/perfil";
         }
 
       if (coverage && coverage.status === "weak") {
         currentReason += " (Cobertura semântica baixa para este nicho)";
         currentUrgencyScore = Math.max(10, currentUrgencyScore - 10);
       }
 
     return {
       problem: currentProblem,
       impact: currentImpact,
       impactLevel: currentImpactLevel,
       solution: currentSolution,
       reason: currentReason,
       action: currentAction,
       actionPath: currentActionPath,
       urgencyScore: currentUrgencyScore
     };
   }
}

export const viralNewsDetector = new ViralNewsDetector();
