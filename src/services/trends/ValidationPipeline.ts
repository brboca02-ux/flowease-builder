import { RawTrend, RankedTrend } from "./TrendCaptureEngine";
import { GenerationContext } from "@/lib/generation-context";
import { SemanticGovernance } from "./SemanticGovernance";

export interface ValidationResult {
  isValid: boolean;
  score: number;
  semanticScore: number;
  profileMatchScore: number;
  classification: "personalizado" | "mercado" | "fraco" | "bloqueado";
   reasons: string[];
   isDuplicate: boolean;
   relevance_score?: number;
   compatibility_score?: number;
   saturation_score?: number;
   dna_filter_status?: "approved" | "rejected" | "warning";
   metadata: {
    origin: string;
    termsDetected: string[];
    fallbackApplied: boolean;
    confidenceScore: number;
  };
}

export class ValidationPipeline {
  private static SOURCE_CONFIDENCE: Record<string, number> = {
    google_trends: 0.9,
    news: 0.8,
    youtube: 0.85,
    reddit: 0.7,
    wikimedia: 0.6,
    stack_exchange: 0.75,
    trends: 0.9
  };

  private static levenshteinDistance(s1: string, s2: string): number {
    const len1 = s1.length;
    const len2 = s2.length;
    const matrix = Array.from({ length: len1 + 1 }, () => new Array(len2 + 1).fill(0));
    for (let i = 0; i <= len1; i++) matrix[i][0] = i;
    for (let j = 0; j <= len2; j++) matrix[0][j] = j;
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
      }
    }
    return matrix[len1][len2];
  }

   private static CATEGORY_BLOCKS: Record<string, string[]> = {
     marketing: [
       "serasa", "spc", "score de credito", "nome limpo", "divida", "negativado", 
       "habeas corpus", "liminar", "peticao", "renegociacao", "acordo de divida",
       "regularizacao de cpf", "tributario", "judicial", "penhora", "busca e apreensao"
     ],
     juridico: ["curso de reels", "dancinha", "engajamento rapido", "seo para iniciantes", "ganhar seguidores"],
     saude: ["marketing digital", "fique rico", "ganhar dinheiro", "criptomoedas", "day trade"],
     financas: ["dancinha", "estetica facial", "harmonizacao", "maquiagem"],
     imobiliario: ["limpar nome", "score baixo", "serasa"],
   };

   public static normalize(text: string): string {
     return text
       .toLowerCase()
       .normalize("NFD")
       .replace(/[\u0300-\u036f]/g, "") // Remove accents
       .replace(/[^a-z0-9\s]/g, "")     // Remove special chars
       .trim();
   }
 
   private static isSemanticDuplicate(t1: string, t2: string): boolean {
     const s1 = this.normalize(t1);
     const s2 = this.normalize(t2);
     if (s1 === s2) return true;
    if (s1.includes(s2) || s2.includes(s1)) return true;
    const maxLen = Math.max(s1.length, s2.length);
    if (maxLen < 5) return false;
    const dist = this.levenshteinDistance(s1, s2);
    const similarity = 1 - dist / maxLen;
    return similarity > 0.8;
  }

   public static validate(trend: RawTrend, ctx: GenerationContext, existingTrends: string[] = []): ValidationResult {
     const rawText = trend.termo + " " + (trend.contexto || "");
     const textToMatch = rawText.toLowerCase();
     const normalizedText = this.normalize(rawText);
     const reasons: string[] = [];
 
     // 0. EXPLICIT BLOCKLIST PROTECTION - Enhanced Anti-Contamination
      const globalExcluded = [
        "bet365", "blaze", "cassino", "tigrinho", "foguetinho", "golpe", "fraude",
        "fake news", "noticia falsa", "piramide financeira"
      ];
      
      const categoryBlocks = this.CATEGORY_BLOCKS[ctx.niche_category || ""] || [];
      const userExclusions = (ctx.excluded_keywords || []).map(k => this.normalize(k));
      const allExclusions = Array.from(new Set([...globalExcluded, ...categoryBlocks, ...userExclusions]));
      
      let isBlocked = allExclusions.some(term => {
        const normTerm = this.normalize(term);
        return normalizedText.includes(normTerm);
      });

      // Semantic Category Blocking - Advanced clusters
      if (!isBlocked && ctx.niche_category === 'marketing') {
         const creditLegalCluster = ["serasa", "spc", "liminar", "judicial", "penhora", "busca e apreensao"];
        const matchedCount = creditLegalCluster.filter(term => normalizedText.includes(term)).length;
        
        // If 3 or more terms of this cluster appear in a marketing niche without explicit adherence, block.
        // Reduced strictness: 2 terms was too aggressive for marketing in financial sector.
         const educationalTerms = ["como fazer", "tutorial", "dicas", "guia", "estrategia", "conteudo", "marketing", "digital", "vendas"];
        const isEducational = educationalTerms.some(t => normalizedText.includes(t));
        
         // Marketing professionals often talk about finance/legal topics for their clients (educational)
         // So we only block if it's purely a legal technical signal without educational context
         if (matchedCount >= 4 && !isEducational) {
          isBlocked = true;
          reasons.push("Bloqueio por cluster semântico incompatível (Crédito/Jurídico em Marketing)");
        }
      }

     if (isBlocked) {
       return {
         isValid: false,
         score: 0,
         semanticScore: 0,
         profileMatchScore: 0,
         classification: "bloqueado",
         reasons: ["Sinal bloqueado por filtro de exclusão (proteção de nicho)"],
         isDuplicate: false,
         metadata: {
           origin: trend.origem,
           termsDetected: [],
           fallbackApplied: false,
           confidenceScore: 0
         }
       };
    }

    const termsDetected = SemanticGovernance.getExplainability(textToMatch, ctx);
    
    // 1. Semantic Deduplication Check
    const isDuplicate = existingTrends.some(t => this.isSemanticDuplicate(t, trend.termo));
    
    // 2. Semantic Score Calculation
     let semanticScore = termsDetected.length * 35; 
     
      // Bonus for monitored keywords - INCREASED WEIGHT
      const monitoredMatches = ctx.monitored_keywords.filter(kw => {
        const normKw = this.normalize(kw);
        return normalizedText.includes(normKw);
      });
      semanticScore += monitoredMatches.length * 45; // Increased from 25
     
     // Bonus for service topics
     const serviceMatches = ctx.service_topics.filter(topic => textToMatch.includes(topic.toLowerCase()));
     semanticScore += serviceMatches.length * 15;

     if (ctx.niche && textToMatch.includes(ctx.niche.toLowerCase())) semanticScore += 50;
     if (ctx.core_offer && textToMatch.includes(ctx.core_offer.toLowerCase())) semanticScore += 25;
     
     // Boost for diagnostic queries
     if (ctx.diagnostic_queries.some(q => textToMatch.includes(q.toLowerCase()))) semanticScore += 30;
     
     semanticScore = Math.min(100, semanticScore);

    // 3. Profile Match Score
    let profileMatchScore = 0;
    if (ctx.is_adapted) {
      if (ctx.target_audience && textToMatch.includes(ctx.target_audience.toLowerCase())) profileMatchScore += 40;
      if (ctx.communication_tone && textToMatch.includes(ctx.communication_tone.toLowerCase())) profileMatchScore += 40;
      if (ctx.keywords.some(kw => textToMatch.includes(kw.toLowerCase()))) profileMatchScore += 20;
    }

    // 4. Source Confidence
    const confidence = this.SOURCE_CONFIDENCE[trend.origem] || 0.5;

    // 5. Global Urgency Protection
    const globalUrgencyKeywords = ["lei", "regr", "norma", "crise", "queda", "alerta", "urgente", "golpe", "fraude", "mudança"];
    const hasGlobalUrgency = globalUrgencyKeywords.some(kw => textToMatch.includes(kw));
    
     // Final Score Logic - Dynamic balancing
     let finalScore = (semanticScore * 0.6) + (profileMatchScore * 0.4) + (confidence * 15);
     
     if (hasGlobalUrgency) {
       finalScore += 25;
       // Protection for local/specific niches
       if (ctx.keywords.some(kw => textToMatch.includes(kw.toLowerCase()))) {
         finalScore += 15;
       }
     }
     
     if (isDuplicate) finalScore -= 150;
 
     // 6. DNA Filtering Refinement
     const dna = ctx.editorial_dna;
     const relevance_score = Math.min(100, (semanticScore * 1.2));
     const compatibility_score = this.calculateCompatibilityScore(textToMatch, dna);
     const saturation_score = this.calculateSaturationScore(textToMatch);
 
     let dna_filter_status: "approved" | "rejected" | "warning" = "approved";
     if (compatibility_score < 30 || relevance_score < 20) {
       dna_filter_status = "rejected";
       finalScore = 0;
     } else if (compatibility_score < 60) {
       dna_filter_status = "warning";
       finalScore *= 0.7;
     }
 
     // Threshold Adjustment - Adaptive based on niche complexity
     let threshold = ctx.is_adapted ? 40 : 25;
     
     // If we detect strong niche keywords, we can be more lenient on overall semantic score
     if (termsDetected.length >= 2) threshold -= 10;
     if (hasGlobalUrgency) threshold = Math.max(15, threshold - 20);

    // Classification
    let classification: ValidationResult["classification"] = "fraco";
    if (finalScore >= 75) classification = "personalizado";
    else if (finalScore >= 45 || (hasGlobalUrgency && finalScore >= 20)) classification = "mercado";
    
    const isValid = finalScore >= threshold && !isDuplicate;
    if (!isValid && !isDuplicate) classification = "bloqueado";

     return {
       isValid,
       score: Math.max(0, Math.min(100, finalScore)),
       semanticScore,
       profileMatchScore,
       classification,
       reasons,
       isDuplicate,
       relevance_score,
       compatibility_score,
       saturation_score,
       dna_filter_status,
       metadata: {
         origin: trend.origem,
         termsDetected,
         fallbackApplied: !ctx.is_adapted,
         confidenceScore: confidence
       }
     };
   }
 
   private static calculateCompatibilityScore(text: string, dna: any): number {
     let score = 50;
     const lowerText = text.toLowerCase();
     if (dna.style_keywords) {
       const matchedKeywords = dna.style_keywords.filter((kw: string) => lowerText.includes(kw.toLowerCase()));
       score += matchedKeywords.length * 10;
     }
     if (dna.vocabulary_expansion) {
       const matchedVocab = dna.vocabulary_expansion.filter((kw: string) => lowerText.includes(kw.toLowerCase()));
       score += matchedVocab.length * 15;
     }
     return Math.max(0, Math.min(100, score));
   }
 
   private static calculateSaturationScore(text: string): number {
     const saturatedTerms = ["promoção", "oferta irresistível", "ganhe dinheiro", "clique aqui", "imperdível"];
     const lowerText = text.toLowerCase();
     let score = 10;
     saturatedTerms.forEach(term => {
       if (lowerText.includes(term)) score += 20;
     });
     return Math.min(100, score);
  }
}
