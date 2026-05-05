 import { GenerationContext } from "@/lib/generation-context";
 import { CoverageReport } from "./SemanticGovernance";
 
 export interface TrendDiagnosis {
   problem: string;
   impact: string;
   impactLevel: "operacional" | "estrategico" | "financeiro" | "reputacional";
   solution: string;
   reason: string;
   action: string;
   actionPath: string;
   urgencyScore: number;
 }
 
 export class TrendDiagnosisService {
   public static generate(
     termo: string,
     contexto: string,
     matchScore: number,
     ctx: GenerationContext,
     sources: string[] = [],
     coverage?: CoverageReport
   ): TrendDiagnosis {
     const t = termo.toLowerCase();
     const c = (contexto || "").toLowerCase();
     const fullText = `${t} ${c}`;
     const niche = ctx.niche;
     const offer = ctx.core_offer;
     const isProfileStrong = ctx.is_adapted;
 
     let problem = "Oportunidade de mercado detectada com base em tendências externas.";
     let impact = "Aumento no volume de discussões e buscas por temas ligados ao seu nicho.";
     let impactLevel: TrendDiagnosis["impactLevel"] = "operacional";
     let solution = "Produzir conteúdo educativo ou de alerta rápido para se posicionar como autoridade.";
     let reason = "Sinal identificado via inteligência de monitoramento multicanal.";
     let action = "Explorar sinal";
       let actionPath = "/agenda/acelera-ia";
     let urgencyScore = 30;
 
     // Source-specific reasoning
     if (sources.includes("youtube")) reason = "Este tema está gerando alta tração em vídeo no YouTube agora.";
     if (sources.includes("reddit")) reason = "Discussões reais de consumidores detectadas no Reddit sobre este tópico.";
     if (sources.includes("wikimedia")) reason = "Curiosidade pública crescente detectada via tráfego na Wikipedia.";
     if (sources.includes("stack_exchange")) reason = "Dúvidas técnicas recorrentes sobre este assunto na Stack Exchange.";
 
     // Match-based reasoning
     if (matchScore > 50) {
       reason = isProfileStrong
         ? `Este sinal tem forte aderência ao seu nicho (${niche}) e ao que você oferece (${offer}).`
         : `Sinal identificado como relevante para seu nicho de ${niche}, mas a precisão total depende da confirmação da sua oferta.`;
       urgencyScore = isProfileStrong ? 65 : 50;
     }
 
     // Specialized logic for different types of trends (Legislative, Crisis, Opportunity)
      const isLegalTerm = fullText.includes("stj") || fullText.includes("stf") || fullText.includes("tribunal") || fullText.includes("judicial");
      const isRegulatory = fullText.includes("lei") || fullText.includes("regr") || fullText.includes("norma") || fullText.includes("decisao") || fullText.includes("portaria");
 
      if (isLegalTerm || isRegulatory) {
        problem = isLegalTerm 
          ? `Sinal jurídico ou institucional relevante detectado no contexto de ${niche}.`
          : `Mudança regulatória ou normativa impactando o setor de ${niche}.`;
        
        impact = isLegalTerm
          ? `Decisões de instâncias superiores podem abrir novos precedentes para sua audiência.`
          : `Novas regras podem exigir adaptação imediata da sua estratégia de ${offer}.`;
          
       impactLevel = "estrategico";
       solution = "Lançar conteúdo de 'Alerta de Mudança' para educar sua audiência sobre os novos requisitos.";
       action = "Gerar Alerta";
          actionPath = "/agenda/acelera-ia";
       urgencyScore = 85;
     } else if (fullText.includes("crise") || fullText.includes("queda") || fullText.includes("perda") || fullText.includes("golpe") || fullText.includes("fraude")) {
       problem = `Sinal de instabilidade ou risco detectado no mercado de ${niche}.`;
       impact = `Aumento da percepção de insegurança por parte do seu público-alvo.`;
       impactLevel = "financeiro";
       solution = `Posicionar a ${offer} como o porto seguro ou solução definitiva contra esta instabilidade.`;
       action = "Criar Campanha de Proteção";
          actionPath = "/agenda/acelera-ia";
       urgencyScore = 90;
     } else if (fullText.includes("novidad") || fullText.includes("tendencia") || fullText.includes("oportunidad") || fullText.includes("explosivo")) {
       problem = `Nova oportunidade de posicionamento identificada para ${niche}.`;
       impact = `Momento ideal para apresentar a ${offer} como solução inovadora e sair na frente.`;
       impactLevel = "estrategico";
       solution = "Publicar uma série de 'Tendências do Setor' para atrair novos leads qualificados.";
       action = "Explorar Oportunidade";
          actionPath = "/agenda/acelera-ia";
       urgencyScore = 75;
     }
 
     // Generic Fallback
     if (!isProfileStrong) {
       problem = "[Genérico] " + problem;
       reason = "Atenção: Confirme seu perfil para receber diagnósticos 100% personalizados.";
       action = "Confirmar Perfil";
       actionPath = "/perfil";
     }
 
     // Coverage impact
     if (coverage && coverage.status === "weak") {
       reason += " (Contexto semântico reduzido para este nicho)";
       urgencyScore = Math.max(10, urgencyScore - 15);
     }
 
     return {
       problem,
       impact,
       impactLevel,
       solution,
       reason,
       action,
       actionPath,
       urgencyScore
     };
   }
 }