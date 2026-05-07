/**
 * Dynamic Templates — gerados a partir do GenerationContext do perfil.
 */
import type { ContentCategory, PostType } from "@/lib/agenda-api";
import type { GenerationContext } from "@/lib/generation-context";
import { deriveAnchorTags } from "@/lib/prompt-engine";

export type DynamicTemplateKind =
  | "educativo"
  | "autoridade"
  | "dor"
  | "objecao"
  | "oportunidade"
  | "cta_consultivo"
  | "cta_comercial"
  | "checklist"
  | "carrossel"
  | "reel_curto"
  | "gancho_rapido"
  | "legenda_pronta"
  | "autoridade_direta"
  | "venda_direta"
  | "prova_social_resultado"
  | "polemica_opiniao"
  | "lifestyle_valores";

export interface DynamicTemplate {
  id: string;
  kind: DynamicTemplateKind;
  category: ContentCategory;
  post_type: PostType;
  name: string;
  hook: string;
  caption: string;
  hashtags: string[];
}

interface KindConfig {
  category: ContentCategory;
  post_type: PostType;
  name: (ctx: GenerationContext) => string;
  hook: (ctx: GenerationContext) => string;
  caption: (ctx: GenerationContext) => string;
}

const CONFIGS: Record<DynamicTemplateKind, KindConfig> = {
  educativo: {
    category: "educational",
    post_type: "carousel",
    name: () => "Mito vs. verdade do seu mercado",
    hook: (c) => `O que ${c.target_audience} acredita sobre ${c.niche} e está errado`,
    caption: (c) => `🚨 MITO QUE ATRAPALHA ${c.target_audience.toUpperCase()}\n\n"${c.niche} é só para quem já tem estrutura." — ERRADO.\n\nNa ${c.company_name}, ajudamos ${c.target_audience} a destravar resultados em ${c.core_offer} mesmo começando do zero.\n\n✅ Diagnóstico claro\n✅ Próximo passo prático\n✅ Sem promessas vazias\n\n👉 ${c.primary_cta}`,
  },
  autoridade: {
    category: "educational",
    post_type: "feed",
    name: () => "Bastidores de quem entende do assunto",
    hook: (c) => `Como pensamos ${c.core_offer} aqui na ${c.company_name}`,
    caption: (c) => `📌 NOSSO MÉTODO EM 3 LINHAS\n\n1. Entender o contexto real de ${c.target_audience}.\n2. Aplicar ${c.core_offer} sem firula.\n3. Medir o que mudou — e ajustar.\n\nPor isso, em ${c.niche}, a gente não vende sorte: vende processo.\n\n${c.primary_cta}`,
  },
  dor: {
    category: "engagement",
    post_type: "feed",
    name: () => "A dor que ninguém fala",
    hook: (c) => `O que mais trava ${c.target_audience} hoje?`,
    caption: (c) => `❓ ENQUETE rápida para ${c.target_audience}:\n\nA) Falta de tempo\nB) Falta de método\nC) Não saber por onde começar\nD) Medo de errar\n\nA resposta mais comum é a (B) — e é exatamente o que ${c.company_name} resolve com ${c.core_offer}.\n\nComenta a sua letra 👇`,
  },
  objecao: {
    category: "educational",
    post_type: "carousel",
    name: () => "Quebra de objeção",
    hook: (c) => `"Mas eu já tentei ${c.niche} antes…"`,
    caption: (c) => `🛡️ A OBJEÇÃO MAIS COMUM\n\n"${c.target_audience} já tentou — não funciona pra mim."\n\nFunciona, mas não do jeito que te venderam. Em ${c.company_name}, ${c.core_offer} é desenhado para o seu contexto, não para um folder genérico.\n\nPor isso a gente começa por diagnóstico, e só depois propõe caminho.\n\n👉 ${c.primary_cta}`,
  },
  oportunidade: {
    category: "sales",
    post_type: "feed",
    name: () => "Janela de oportunidade",
    hook: (c) => `Por que agir agora em ${c.niche} importa`,
    caption: (c) => `⏳ ${c.niche.toUpperCase()} EM 2026\n\nQuem se posiciona primeiro colhe primeiro. Cada semana adiando ${c.core_offer} é uma semana de oportunidade na mão da concorrência.\n\nNa ${c.company_name}, ajudamos ${c.target_audience} a sair da paralisia e entrar em movimento.\n\n${c.primary_cta}`,
  },
  cta_consultivo: {
    category: "sales",
    post_type: "feed",
    name: () => "Diagnóstico gratuito",
    hook: (c) => `Diagnóstico ${c.niche} em 5 min`,
    caption: (c) => `🔍 DIAGNÓSTICO EXPRESS — GRATUITO\n\nEm 5 minutos, ${c.company_name} mostra:\n1. Onde ${c.target_audience} está perdendo tempo/dinheiro\n2. Qual o próximo passo viável em ${c.core_offer}\n3. O que NÃO faz sentido para o seu caso\n\nSem compromisso. Sem enrolação.\n\n${c.primary_cta}`,
  },
  cta_comercial: {
    category: "sales",
    post_type: "feed",
    name: () => "Convite direto",
    hook: (c) => `Pronto para destravar ${c.core_offer}?`,
    caption: (c) => `🎯 SE VOCÊ CHEGOU ATÉ AQUI…\n\n…provavelmente já entendeu que ${c.niche} sem método é loteria.\n\nNa ${c.company_name}, aplicamos ${c.core_offer} para ${c.target_audience} com etapas claras e responsabilidade definida.\n\n${c.primary_cta}`,
  },
  checklist: {
    category: "educational",
    post_type: "carousel",
    name: () => "Checklist essencial",
    hook: (c) => `Checklist mínimo de ${c.niche}`,
    caption: (c) => `✅ CHECKLIST MÍNIMO PARA ${c.target_audience.toUpperCase()}\n\n[ ] Você sabe onde está hoje em ${c.niche}?\n[ ] Tem clareza de qual é o próximo passo?\n[ ] Sabe o que NÃO entregar para terceiros?\n[ ] Tem método ou está improvisando?\n[ ] Mede o resultado de cada ação?\n\nSe marcou menos de 3, ${c.core_offer} pode ajudar.\n\n${c.primary_cta}`,
  },
  carrossel: {
    category: "educational",
    post_type: "carousel",
    name: () => "Carrossel autoridade",
    hook: (c) => `5 passos práticos em ${c.niche}`,
    caption: (c) => `🗂️ 5 PASSOS PARA ${c.target_audience.toUpperCase()}\n\n1. Diagnóstico honesto.\n2. Definir o objetivo real.\n3. Aplicar ${c.core_offer} de forma faseada.\n4. Medir indicadores certos.\n5. Ajustar com frequência semanal.\n\nÉ assim que ${c.company_name} entrega resultado em ${c.niche}.\n\n${c.primary_cta}`,
  },
  reel_curto: {
    category: "engagement",
    post_type: "reels",
    name: () => "Reel curto de impacto",
    hook: (c) => `Pare tudo se você é ${c.target_audience}`,
    caption: (c) => `🎬 PARE TUDO\n\nSe você é ${c.target_audience} e não tem clareza sobre ${c.core_offer}, está deixando dinheiro na mesa.\n\nA ${c.company_name} resolve isso em poucas conversas.\n\n${c.primary_cta}`,
  },
  gancho_rapido: {
    category: "engagement",
    post_type: "story",
    name: () => "Gancho rápido para Stories",
    hook: (c) => `Você comete esse erro em ${c.niche}?`,
    caption: (c) => `👀 ERRO COMUM\n\nMuito ${c.target_audience} pula a etapa de diagnóstico e vai direto para a execução.\n\nResultado: gasta tempo, gasta dinheiro, e volta para a estaca zero.\n\nNa ${c.company_name}, a gente faz o caminho ao contrário.\n\n${c.primary_cta}`,
  },
  legenda_pronta: {
    category: "inspirational",
    post_type: "feed",
    name: () => "Legenda pronta de recomeço",
    hook: (c) => `Recomeço para ${c.target_audience}`,
    caption: (c) => `💚 RECOMEÇO COM MÉTODO\n\nJá passou da hora de ${c.target_audience} parar de tentar resolver ${c.niche} sozinho.\n\nA ${c.company_name} caminha junto, com ${c.core_offer} desenhado pra você.\n\nSempre dá tempo de recomeçar — desde que a próxima decisão seja melhor que a última.`,
  },
  autoridade_direta: {
    category: "educational",
    post_type: "feed",
    name: (c) => `Autoridade em ${c.niche}`,
    hook: (c) => `O segredo para dominar ${c.niche} em 2026`,
    caption: (c) => `🚀 DOMINANDO ${c.niche.toUpperCase()}\n\nNão é sobre sorte, é sobre ${c.core_offer}. Na ${c.company_name}, validamos o caminho para ${c.target_audience}.\n\nA base da nossa autoridade:\n1. Dados reais.\n2. Execução técnica.\n3. Foco em ${c.target_audience}.\n\n👉 ${c.primary_cta}`,
  },
  venda_direta: {
    category: "sales",
    post_type: "feed",
    name: (c) => `Oportunidade em ${c.core_offer}`,
    hook: (c) => `A solução definitiva para ${c.target_audience}`,
    caption: (c) => `💼 ${c.core_offer.toUpperCase()} DISPONÍVEL\n\nCansado de tentar resolver ${c.niche} sozinho? A ${c.company_name} entrega o que ${c.target_audience} realmente precisa.\n\nPor que escolher a gente:\n✅ Resultados validados.\n✅ Suporte especializado.\n✅ Foco total em ${c.niche}.\n\n🎯 ${c.primary_cta}`,
  },
  prova_social_resultado: {
    category: "engagement",
    post_type: "feed",
    name: () => "Resultado real comprovado",
    hook: (c) => `Como ajudamos ${c.target_audience} a destravar resultados`,
    caption: (c) => `📈 MAIS UM CASO DE SUCESSO\n\nMais um cliente de ${c.niche} alcançando o próximo nível com ${c.core_offer}. \n\nNão vendemos promessas, entregamos a realidade que ${c.target_audience} busca.\n\nQuer ser o próximo? 👇\n\n${c.primary_cta}`,
  },
  polemica_opiniao: {
    category: "engagement",
    post_type: "feed",
    name: () => "Opinião forte do mercado",
    hook: (c) => `O que ninguém te conta sobre ${c.niche}`,
    caption: (c) => `🎙️ ALGUÉM PRECISAVA DIZER ISSO\n\nMuitos dizem que ${c.niche} é fácil. A verdade? Sem ${c.core_offer}, você está apenas perdendo tempo.\n\nNa ${c.company_name}, não seguimos a manada. Focamos no que traz retorno para ${c.target_audience}.\n\nConcorda ou discorda? 👇`,
  },
  lifestyle_valores: {
    category: "inspirational",
    post_type: "feed",
    name: () => "Valores e Estilo de Vida",
    hook: (c) => `Por trás da ${c.company_name}: nossos valores`,
    caption: (c) => `🥃 LIFESTYLE & ESTRATÉGIA\n\nViver de ${c.niche} exige mais que técnica, exige mentalidade. Aqui na ${c.company_name}, acreditamos que ${c.target_audience} merece o melhor.\n\nEquilíbrio, foco e ${c.core_offer} de alta performance.\n\nSalva esse post se você joga o mesmo jogo. 🥃`,
  },
};

const KIND_ORDER: DynamicTemplateKind[] = [
  "educativo",
  "autoridade",
  "dor",
  "objecao",
  "oportunidade",
  "cta_consultivo",
  "cta_comercial",
  "checklist",
  "carrossel",
  "reel_curto",
  "gancho_rapido",
  "legenda_pronta",
  "autoridade_direta",
  "venda_direta",
  "prova_social_resultado",
  "polemica_opiniao",
  "lifestyle_valores",
];

export function generateDynamicTemplates(ctx: GenerationContext): DynamicTemplate[] {
  const anchors = deriveAnchorTags(ctx);
  return KIND_ORDER.map((kind) => {
    const cfg = CONFIGS[kind];
    return {
      id: `tpl-${kind}-${ctx.fingerprint.slice(-8)}`,
      kind,
      category: cfg.category,
      post_type: cfg.post_type,
      name: cfg.name(ctx),
      hook: cfg.hook(ctx),
      caption: cfg.caption(ctx),
      hashtags: anchors,
    };
  });
}
