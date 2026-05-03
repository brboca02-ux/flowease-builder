 import { supabase } from "@/integrations/supabase/client";
 import { ContentProfile } from "@/lib/profile-utils";
  import { SemanticGovernance, CoverageReport } from "./SemanticGovernance";
  import { ExternalHypeManager } from "./adapters/ExternalHypeAdapter";

 export type TrendSource = "trends" | "news" | "social" | "youtube" | "reddit" | "wikimedia" | "stack_exchange";
 
 export interface RawTrend {
   termo: string;
   origem: TrendSource;
   volume?: number;
   data?: string;
   contexto?: string;
   url?: string;
   metadata?: any;
 }

export interface RankedTrend {
  termo: string;
  score: number;
  fontes: string[];
   prioridade: "baixa" | "media" | "alta" | "urgente" | "critica";
   urgency: "baixa" | "media" | "alta" | "imediata" | "instantanea";
   urgencyScore?: number;
   impactLevel?: "operacional" | "estrategico" | "financeiro" | "reputacional";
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

 export class TrendCaptureEngine {
   private get relevantKeywords() {
     return SemanticGovernance.getAllKeywords();
   }

   public async fetchNews(): Promise<RawTrend[]> {
     try {
       // Don't call edge function if we are in a test environment
       if (typeof window === 'undefined' && process.env.NODE_ENV === 'test') {
         return [{ termo: "Notícia Teste", origem: "news" as const, contexto: "Contexto news" }];
       }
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
     const keywords = this.relevantKeywords;
     // If there are no keywords (dictionary empty or failing), we allow everything as fallback
     // to avoid empty results, but usually dictionary should have at least core niche terms.
     if (!keywords || keywords.length === 0) return trends;
     
     return trends.filter(t => {
       const text = (t.termo + " " + (t.contexto || "")).toLowerCase();
       return keywords.some(kw => text.includes(kw));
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
      const coverage = SemanticGovernance.calculateCoverage(profile?.niche || undefined, profile?.core_offer || undefined);
      const keywords = this.relevantKeywords;

      const [news, social, gtrends, external] = await Promise.all([
        this.fetchNews(),
        this.fetchSocialSignals(),
        this.fetchGoogleTrends(),
        profile ? ExternalHypeManager.fetchAll(profile, keywords) : Promise.resolve([])
      ]);

      const allTrends = [...news, ...social, ...gtrends, ...external];
      const filtered = this.filterByRelevance(allTrends);
      const unique = this.deduplicate(filtered);

      const ranked: RankedTrend[] = [];

      unique.forEach((data, key) => {
        let score = 0;
      const sources = Array.from(data.sources);
      const isDeepExtract = data.trend.metadata?.is_deep_extract === true;
  
        // 1. Source Weight (Base Hype)
        if (data.sources.has("trends")) score += 35; // Increased trends weight
        if (data.sources.has("news")) score += 25;
        if (data.sources.has("youtube")) score += 25;
        if (data.sources.has("reddit")) score += 20;
        if (data.sources.has("wikimedia")) score += 15;
        if (data.sources.has("stack_exchange")) score += 20;
        if (data.sources.has("social")) score += 20;
  
        const lowerTerm = key.toLowerCase();
      // Base score now highly dependent on niche coverage to avoid tax/legal bias for everyone
      const baseUrgencyKeywords = ["bloqueio", "penhora", "sujo", "divida", "abusivo", "imposto", "fraude", "golpe", "alerta", "urgente"];
      const hasGlobalUrgency = baseUrgencyKeywords.some(w => lowerTerm.includes(w));
      
      if (hasGlobalUrgency) score += 12; // Adjusted global weight
      if (sources.length > 1) score += 15;

      let matchScore = 0;
      const textToMatch = (key + " " + (data.trend.contexto || "")).toLowerCase();
      
       if (profile) {
         const niche = (profile.niche || "").toLowerCase();
          const offer = (profile.core_offer || "").toLowerCase();
          const audience = (profile.target_audience || "").toLowerCase();
          const tone = (profile.communication_tone || "").toLowerCase();
          const isNicheConfirmed = profile.confirmed_fields?.includes('niche');
          const isOfferConfirmed = profile.confirmed_fields?.includes('core_offer');
          
          // 1. Niche Match (High weight)
          if (niche && textToMatch.includes(niche)) matchScore += isNicheConfirmed ? 50 : 25;
          
          // 2. Offer Match (Medium weight)
          if (offer && textToMatch.includes(offer)) matchScore += isOfferConfirmed ? 40 : 20;
          
          // 3. Recency Bonus (if data is available)
          if (data.trend.data) {
            const hours = (Date.now() - new Date(data.trend.data).getTime()) / (1000 * 3600);
            if (hours < 24) matchScore += 10;
            else if (hours < 72) matchScore += 5;
          }

          // 4. Audience & Tone (Contextual)
          if (audience && textToMatch.includes(audience)) matchScore += 10;
          if (tone && textToMatch.includes(tone)) matchScore += 5;
          
          // 5. Semantic coverage multiplier (System confidence)
          if (coverage.status === "strong") matchScore += 10;
          
          // 6. Bonus for high confidence profile (Confirmed fields)
          if (isNicheConfirmed && isOfferConfirmed) matchScore += 10;
          
          // 7. Strict niche enforcement: if profile is adapted and match is weak, demote heavily.
          // Only demote if it's NOT a high urgency global signal (like an alert).
          if (profile.is_adapted && matchScore < 30 && !hasGlobalUrgency) {
            score -= 120; // Aggressive noise filter
          }
          
          // 8. Global Signal Protection: high urgency signals shouldn't be totally hidden but can be lower ranked.
          if (hasGlobalUrgency && matchScore < 20) {
            score += 5; // Slight boost to keep visible as "Generic Market Signal"
          }
        }

      const isGeneric = !profile || !profile.is_adapted || matchScore < 45;
      const finalScore = Math.max(0, Math.min(100, score + (matchScore * 0.7)));
      
        const matchedTerms = SemanticGovernance.getExplainability(textToMatch);
        const explanation = matchedTerms.length > 0 
          ? `Este sinal apareceu pois detectamos termos como "${matchedTerms.slice(0, 2).join(", ")}" que são relevantes para ${profile?.niche || "seu perfil"}.`
          : (isDeepExtract ? "Diagnóstico extraído diretamente da URL informada." : data.trend.contexto || "Sinal de mercado relevante.");

        const diagnosis = this.generateDiagnosis(data.trend.termo, matchScore, profile, sources, coverage);
        diagnosis.reason = explanation; // Force clear explanation
       
       let prioridade: RankedTrend["prioridade"] = "baixa";
       let urgency: RankedTrend["urgency"] = "baixa";
       
       if (finalScore >= 90) { prioridade = "critica"; urgency = "instantanea"; }
       else if (finalScore >= 75) { prioridade = "urgente"; urgency = "imediata"; }
       else if (finalScore >= 60) { prioridade = "alta"; urgency = "alta"; }
       else if (finalScore >= 40) { prioridade = "media"; urgency = "media"; }
       else { prioridade = "baixa"; urgency = "baixa"; }

      ranked.push({
        termo: data.trend.termo,
        score: finalScore,
        fontes: sources,
        prioridade,
        urgency,
         ...diagnosis,
         matchScore,
         matchLevel: matchScore > 85 ? "high" : matchScore > 50 ? "medium" : "low",
         isGeneric,
         semanticCoverage: coverage,
         matchedTerms,
         contextReliability: coverage.status === "strong" ? "high" : "low",
         actionPath: data.trend.url ? `/acelera-ia/gerar?url=${encodeURIComponent(data.trend.url)}` : diagnosis.actionPath
      });
    });

      // Filter out total irrelevance for adapted profiles
      return ranked
        .filter(r => !profile?.is_adapted || r.score > 15)
        .sort((a, b) => b.score - a.score)
        .slice(0, 24);
  }

    private generateDiagnosis(
      termo: string, 
      matchScore: number, 
      profile?: ContentProfile, 
      sources?: string[],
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
     const t = termo.toLowerCase();
     const niche = profile?.niche || "seu nicho";
     const offer = profile?.core_offer || "sua oferta principal";
      const isNicheConfirmed = profile?.confirmed_fields?.includes('niche');
       const isOfferConfirmed = profile?.confirmed_fields?.includes('core_offer');
      const isProfileStrong = isNicheConfirmed && isOfferConfirmed;
     
     let currentProblem = "Oportunidade de mercado detectada com base em tendências externas.";
     let currentImpact = "Aumento no volume de discussões e buscas por temas ligados ao seu nicho.";
     let currentImpactLevel: "operacional" | "estrategico" | "financeiro" | "reputacional" = "operacional";
     let currentSolution = "Produzir conteúdo educativo ou de alerta rápido para se posicionar como autoridade.";
     let currentReason = "Sinal identificado via inteligência de monitoramento multicanal.";
     let currentAction = "Explorar sinal";
     let currentActionPath = "/acelera-ia";
     let currentUrgencyScore = 30;

     // Custom reasons based on sources
     if (sources?.includes("youtube")) currentReason = "Este tema está gerando alta tração em vídeo no YouTube agora.";
     if (sources?.includes("reddit")) currentReason = "Discussões reais de consumidores detectadas no Reddit sobre este tópico.";
     if (sources?.includes("wikimedia")) currentReason = "Curiosidade pública crescente detectada via tráfego na Wikipedia.";
     if (sources?.includes("stack_exchange")) currentReason = "Dúvidas técnicas recorrentes sobre este assunto na Stack Exchange.";
 
      if (matchScore > 50) {
        currentReason = isProfileStrong 
          ? `Este sinal tem forte aderência ao seu nicho (${niche}) e ao que você oferece (${offer}).`
          : `Sinal identificado como relevante para seu nicho de ${niche}, mas a precisão total depende da confirmação da sua oferta.`;
        currentUrgencyScore = isProfileStrong ? 65 : 50;
      }
 
     if (t.includes("bloqueio") || t.includes("sisbajud")) {
       currentProblem = `Nova onda de bloqueios judiciais via SisbaJud detectada no nicho de ${niche}.`;
       currentImpact = `Risco iminente de paralisação financeira para seus clientes. Impacto direto na sua conversão de ${offer}.`;
       currentImpactLevel = "financeiro";
       currentSolution = "Lançar imediatamente um alerta de 'Blindagem de Conta' e oferecer sua consultoria técnica.";
       currentAction = "Gerar Alerta Urgente";
       currentActionPath = "/acelera-ia/gerar?template=alerta-bloqueio";
       currentUrgencyScore = 95;
     } else if (t.includes("serasa") || t.includes("score")) {
       currentProblem = "Atualização crítica no Score Serasa 2.0 mudando critérios de aprovação de crédito.";
       currentImpact = `Sua audiência perderá poder de compra. Isso aumenta a dor por 'Recuperação de Crédito' vinculada a ${offer}.`;
       currentImpactLevel = "estrategico";
       currentSolution = "Criar um guia prático: 'Como o Novo Score afeta quem busca ${offer}' para capturar leads.";
       currentAction = "Criar Isca Digital";
       currentActionPath = "/acelera-ia/gerar?template=isca-score";
       currentUrgencyScore = 80;
     } else if (t.includes("juros") || t.includes("abusivo")) {
       currentProblem = "Precedente jurídico favorável à revisão de juros em contratos de ${niche}.";
       currentImpact = `Oportunidade de ouro para escalar ${offer}. O mercado está buscando exatamente essa solução agora.`;
       currentImpactLevel = "financeiro";
       currentSolution = "Publicar vídeo comparativo mostrando a economia real que o cliente terá com sua ajuda.";
       currentAction = "Ver Estratégia VSL";
       currentActionPath = "/acelera-ia/estrategia?focus=juros-abusivos";
       currentUrgencyScore = 85;
     } else if (t.includes("holding") || t.includes("heranca")) {
       currentProblem = "Mudança na tributação de sucessão patrimonial gerando corrida por Holdings.";
       currentImpact = "Famílias de alto padrão estão em busca de proteção imediata para evitar inventários caros.";
       currentImpactLevel = "reputacional";
       currentSolution = "Promover um Webinar fechado sobre 'Holding Familiar 2026' para sua base qualificada.";
       currentAction = "Lançar Campanha";
       currentActionPath = "/acelera-ia/campanha?type=holding";
       currentUrgencyScore = 75;
     } else if (t.includes("imposto") || t.includes("receita")) {
       currentProblem = "Intensificação da malha fina via IA da Receita Federal este mês.";
       currentImpact = "Risco de notificações automáticas para clientes que utilizam ${offer} de forma irregular.";
       currentImpactLevel = "financeiro";
       currentSolution = "Oferecer um 'Check-up de Conformidade' gratuito como porta de entrada para seu serviço premium.";
       currentAction = "Resolver Agora";
       currentActionPath = "/agenda/regularizacao";
       currentUrgencyScore = 90;
     }
 
        if (!isProfileStrong) {
          if (profile?.is_adapted === false) {
            currentProblem = "[Genérico] " + currentProblem;
            currentReason = "Atenção: Confirme seu perfil para receber diagnósticos 100% personalizados.";
            currentAction = "Confirmar Perfil";
            currentActionPath = "/perfil";
          } else if (!isOfferConfirmed) {
            currentProblem = "[Precisão Parcial] " + currentProblem;
            currentReason = "Sinal relevante para o nicho, mas sua oferta principal ainda não foi confirmada.";
            currentAction = "Refinar Oferta";
            currentActionPath = "/perfil";
          }
        }
 
       if (coverage && coverage.status === "weak") {
         currentReason += " (Contexto semântico reduzido para este nicho)";
         currentUrgencyScore = Math.max(10, currentUrgencyScore - 15);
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

export const trendCaptureEngine = new TrendCaptureEngine();
