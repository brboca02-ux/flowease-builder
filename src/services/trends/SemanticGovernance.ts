    {
      id: "lawyer_marketing",
      niche: "advocacia",
      description: "Marketing e gestão para advogados",
      keywords: ["marketing juridico", "gestao de escritorio", "oab", "honorarios", "prospeccao de clientes"],
      priority: 2
    },
    {
      id: "digital_marketing",
      niche: "marketing digital",
      description: "Termos gerais de marketing e vendas",
      keywords: ["vendas", "trafego pago", "anuncios", "conversao", "copywriting", "social media", "conteudo", "lancamento"],
      priority: 2
    },
 export interface SemanticTheme {
   id: string;
   niche: string;
   description: string;
   keywords: string[];
   priority: number;
 }
 
 export const SEMANTIC_DICTIONARY: SemanticTheme[] = [
   {
     id: "debt_recovery",
     niche: "recuperacao de credito",
     description: "Termos ligados a dívidas, juros e score",
     keywords: ["divida", "banco", "juros", "negativacao", "score", "spc", "serasa", "renegociacao", "limpa nome", "superendividamento"],
     priority: 1
   },
   {
     id: "judicial_defense",
     niche: "direito bancario",
     description: "Termos ligados a defesas judiciais e bloqueios",
     keywords: ["penhora", "bloqueio judicial", "sisbajud", "bacenjud", "abusivo", "revisional"],
     priority: 1
   },
   {
     id: "tax_protection",
     niche: "tributario",
     description: "Termos ligados a impostos e receita federal",
     keywords: ["imposto", "receita federal", "malha fina", "tributacao", "isencao", "irpf"],
     priority: 1
   },
   {
     id: "asset_protection",
     niche: "holding",
     description: "Termos ligados a holding e sucessão",
     keywords: ["holding", "heranca", "sucessao", "patrimonio", "inventario", "blindagem"],
     priority: 1
   }
 ];
 
 export interface CoverageReport {
   score: number; // 0-100
   matchedThemes: string[];
   status: "strong" | "weak" | "missing";
   missingContext?: string;
 }
 
 export class SemanticGovernance {
   public static calculateCoverage(niche?: string, offer?: string): CoverageReport {
     if (!niche && !offer) return { score: 0, matchedThemes: [], status: "missing" };
 
     const targetNiche = (niche || "").toLowerCase();
     const targetOffer = (offer || "").toLowerCase();
     
      const matched = SEMANTIC_DICTIONARY.filter(theme => {
        const nicheMatch = targetNiche.includes(theme.niche) || theme.niche.includes(targetNiche);
        const offerMatch = theme.keywords.some(kw => targetOffer.includes(kw));
        return nicheMatch || offerMatch;
      });
 
     let score = matched.length * 30;
     
     // Bonus for direct niche match
     if (matched.some(t => targetNiche.includes(t.niche) || t.niche.includes(targetNiche))) {
       score += 40;
     }
 
     const finalScore = Math.min(100, score);
     
     return {
       score: finalScore,
       matchedThemes: matched.map(m => m.id),
       status: finalScore >= 70 ? "strong" : finalScore > 0 ? "weak" : "missing",
       missingContext: finalScore < 70 ? `Faltam termos específicos para o nicho "${niche}" no dicionário.` : undefined
     };
   }
 
   public static getExplainability(text: string): string[] {
     const lowerText = text.toLowerCase();
     const foundKeywords: string[] = [];
     
     SEMANTIC_DICTIONARY.forEach(theme => {
       theme.keywords.forEach(kw => {
         if (lowerText.includes(kw)) {
           foundKeywords.push(kw);
         }
       });
     });
     
     return Array.from(new Set(foundKeywords));
   }
 
   public static getAllKeywords(): string[] {
     return Array.from(new Set(SEMANTIC_DICTIONARY.flatMap(t => t.keywords)));
   }
 }