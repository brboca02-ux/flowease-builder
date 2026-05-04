export interface SemanticTheme {
   id: string;
   niche: string;
   description: string;
   keywords: string[];
   priority: number;
 }
 
 import type { GenerationContext } from "@/lib/generation-context";
 
 /**
  * O dicionário semântico foi movido para uma estrutura dinâmica baseada no perfil.
  * Mantemos apenas exemplos de referência para categorização neutra.
  */
 export const SEMANTIC_DICTIONARY: SemanticTheme[] = [
   {
     id: "general_marketing",
     niche: "marketing",
     description: "Termos gerais de marketing e vendas",
     keywords: ["vendas", "anuncios", "conversao", "conteudo", "estrategia"],
     priority: 3
   },
   {
     id: "general_business",
     niche: "negocios",
     description: "Termos de gestão e mercado",
     keywords: ["gestao", "mercado", "inovacao", "tendencia", "crescimento"],
     priority: 3
   }
 ];
 
 export interface CoverageReport {
   score: number; // 0-100
   matchedThemes: string[];
   status: "strong" | "weak" | "missing";
   missingContext?: string;
 }
 
 export class SemanticGovernance {
   /**
    * Calcula a cobertura semântica baseada no GenerationContext.
    * Substitui o dicionário estático por validação de keywords do perfil.
    */
   public static calculateCoverage(ctx: GenerationContext): CoverageReport {
     if (!ctx.is_adapted) return { score: 0, matchedThemes: [], status: "missing" };
 
     let score = 0;
     const hasKeywords = ctx.keywords && ctx.keywords.length > 0;
     const hasNiche = ctx.niche && ctx.niche !== "seu mercado";
     const hasOffer = ctx.core_offer && ctx.core_offer !== "sua oferta principal";
 
      if (hasNiche) score += 50;
      if (hasOffer) score += 30;
      if (hasKeywords) score += 20;
 
     const finalScore = Math.min(100, score);
     
     return {
       score: finalScore,
       matchedThemes: hasKeywords ? ["user_keywords"] : [],
       status: finalScore >= 70 ? "strong" : finalScore > 0 ? "weak" : "missing",
       missingContext: finalScore < 70 ? "Complete seu perfil para aumentar a precisão da captura de tendências." : undefined
     };
   }
 
   /**
    * Explica a relação do texto com o contexto do usuário.
    */
   public static getExplainability(text: string, ctx: GenerationContext): string[] {
     const lowerText = text.toLowerCase();
     const foundKeywords: string[] = [];
     
      // 1. Check user keywords and topics
     const allKws = Array.from(new Set([
       ...ctx.keywords,
       ...ctx.monitored_keywords,
       ...ctx.service_topics,
       ...this.extractServiceGroupKeywords(ctx.service_groups)
     ]));
     allKws.forEach(kw => {
       if (lowerText.includes(kw.toLowerCase())) {
         foundKeywords.push(kw);
       }
     });
 
     // 2. Check niche/offer as fallback keywords
     if (ctx.niche && lowerText.includes(ctx.niche.toLowerCase())) foundKeywords.push(ctx.niche);
     if (ctx.core_offer && lowerText.includes(ctx.core_offer.toLowerCase())) foundKeywords.push(ctx.core_offer);
     
    return Array.from(new Set(foundKeywords));
  }

  private static extractServiceGroupKeywords(serviceGroups: any): string[] {
    if (!serviceGroups || typeof serviceGroups !== 'object') return [];
    const keywords: string[] = [];
    Object.values(serviceGroups).forEach((group: any) => {
      if (group && Array.isArray(group.keywords)) {
        keywords.push(...group.keywords);
      }
      if (group && Array.isArray(group.template_topics)) {
        keywords.push(...group.template_topics);
      }
    });
    return keywords;
  }
 
   public static getAllKeywords(): string[] {
     return Array.from(new Set(SEMANTIC_DICTIONARY.flatMap(t => t.keywords)));
   }
 }