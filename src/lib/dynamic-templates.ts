/**
 * Dynamic Templates — gerados a partir do GenerationContext do perfil.
 *
 * Substitui o antigo `dsvTemplateDefinitions.ts` (templates fixos sobre
 * recuperação de crédito). Todos os modelos aqui são neutros e usam apenas
 * variáveis vindas do perfil confirmado pelo usuário.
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
  autoridade_direta: {
    category: "educational",
    post_type: "feed",
    name: (c) => `Autoridade em ${c.niche}`,
    hook: (c) => `O segredo para dominar ${c.niche} em 2026`,
    caption: (c) => `🚀 DOMINANDO ${c.niche.toUpperCase()}

Não é sobre sorte, é sobre ${c.core_offer}. Na ${c.company_name}, validamos o caminho para ${c.target_audience}.

A base da nossa autoridade:
1. Dados reais.
2. Execução técnica.
3. Foco em ${c.target_audience}.

👉 ${c.primary_cta}`,
  },
  venda_direta: {
    category: "sales",
    post_type: "feed",
    name: (c) => `Oportunidade em ${c.core_offer}`,
    hook: (c) => `A solução definitiva para ${c.target_audience}`,
    caption: (c) => `💼 ${c.core_offer.toUpperCase()} DISPONÍVEL

Cansado de tentar resolver ${c.niche} sozinho? A ${c.company_name} entrega o que ${c.target_audience} realmente precisa.

Por que escolher a gente:
✅ Resultados validados.
✅ Suporte especializado.
✅ Foco total em ${c.niche}.

🎯 ${c.primary_cta}`,
  },
  prova_social_resultado: {
    category: "engagement",
    post_type: "feed",
    name: () => "Resultado real comprovado",
    hook: (c) => `Como ajudamos ${c.target_audience} a destravar resultados`,
    caption: (c) => `📈 MAIS UM CASO DE SUCESSO

Mais um cliente de ${c.niche} alcançando o próximo nível com ${c.core_offer}. 

Não vendemos promessas, entregamos a realidade que ${c.target_audience} busca.

Quer ser o próximo? 👇

${c.primary_cta}`,
  },
  polemica_opiniao: {
    category: "engagement",
    post_type: "feed",
    name: () => "Opinião forte do mercado",
    hook: (c) => `O que ninguém te conta sobre ${c.niche}`,
    caption: (c) => `🎙️ ALGUÉM PRECISAVA DIZER ISSO

Muitos dizem que ${c.niche} é fácil. A verdade? Sem ${c.core_offer}, você está apenas perdendo tempo.

Na ${c.company_name}, não seguimos a manada. Focamos no que traz retorno para ${c.target_audience}.

Concorda ou discorda? 👇`,
  },
  lifestyle_valores: {
    category: "inspirational",
    post_type: "feed",
    name: () => "Valores e Estilo de Vida",
    hook: (c) => `Por trás da ${c.company_name}: nossos valores`,
    caption: (c) => `🥃 LIFESTYLE & ESTRATÉGIA

Viver de ${c.niche} exige mais que técnica, exige mentalidade. Aqui na ${c.company_name}, acreditamos que ${c.target_audience} merece o melhor.

Equilíbrio, foco e ${c.core_offer} de alta performance.

Salva esse post se você joga o mesmo jogo. 🥃`,
  },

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
    caption: (c) => `🚨 MITO QUE ATRAPALHA ${c.target_audience.toUpperCase()}

"${c.niche} é só para quem já tem estrutura." — ERRADO.

Na ${c.company_name}, ajudamos ${c.target_audience} a destravar resultados em ${c.core_offer} mesmo começando do zero.

✅ Diagnóstico claro
✅ Próximo passo prático
✅ Sem promessas vazias

👉 ${c.primary_cta}`,
  },
  autoridade: {
    category: "educational",
    post_type: "feed",
    name: () => "Bastidores de quem entende do assunto",
    hook: (c) => `Como pensamos ${c.core_offer} aqui na ${c.company_name}`,
    caption: (c) => `📌 NOSSO MÉTODO EM 3 LINHAS

1. Entender o contexto real de ${c.target_audience}.
2. Aplicar ${c.core_offer} sem firula.
3. Medir o que mudou — e ajustar.

Por isso, em ${c.niche}, a gente não vende sorte: vende processo.

${c.primary_cta}`,
  },
  dor: {
    category: "engagement",
    post_type: "feed",
    name: () => "A dor que ninguém fala",
    hook: (c) => `O que mais trava ${c.target_audience} hoje?`,
    caption: (c) => `❓ ENQUETE rápida para ${c.target_audience}:

A) Falta de tempo
B) Falta de método
C) Não saber por onde começar
D) Medo de errar

A resposta mais comum é a (B) — e é exatamente o que ${c.company_name} resolve com ${c.core_offer}.

Comenta a sua letra 👇`,
  },
  objecao: {
    category: "educational",
    post_type: "carousel",
    name: () => "Quebra de objeção",
    hook: (c) => `"Mas eu já tentei ${c.niche} antes…"`,
    caption: (c) => `🛡️ A OBJEÇÃO MAIS COMUM

"${c.target_audience} já tentou — não funciona pra mim."

Funciona, mas não do jeito que te venderam. Em ${c.company_name}, ${c.core_offer} é desenhado para o seu contexto, não para um folder genérico.

Por isso a gente começa por diagnóstico, e só depois propõe caminho.

👉 ${c.primary_cta}`,
  },
  oportunidade: {
    category: "sales",
    post_type: "feed",
    name: () => "Janela de oportunidade",
    hook: (c) => `Por que agir agora em ${c.niche} importa`,
    caption: (c) => `⏳ ${c.niche.toUpperCase()} EM 2026

Quem se posiciona primeiro colhe primeiro. Cada semana adiando ${c.core_offer} é uma semana de oportunidade na mão da concorrência.

Na ${c.company_name}, ajudamos ${c.target_audience} a sair da paralisia e entrar em movimento.

${c.primary_cta}`,
  },
  cta_consultivo: {
    category: "sales",
    post_type: "feed",
    name: () => "Diagnóstico gratuito",
    hook: (c) => `Diagnóstico ${c.niche} em 5 min`,
    caption: (c) => `🔍 DIAGNÓSTICO EXPRESS — GRATUITO

Em 5 minutos, ${c.company_name} mostra:
1. Onde ${c.target_audience} está perdendo tempo/dinheiro
2. Qual o próximo passo viável em ${c.core_offer}
3. O que NÃO faz sentido para o seu caso

Sem compromisso. Sem enrolação.

${c.primary_cta}`,
  },
  cta_comercial: {
    category: "sales",
    post_type: "feed",
    name: () => "Convite direto",
    hook: (c) => `Pronto para destravar ${c.core_offer}?`,
    caption: (c) => `🎯 SE VOCÊ CHEGOU ATÉ AQUI…

…provavelmente já entendeu que ${c.niche} sem método é loteria.

Na ${c.company_name}, aplicamos ${c.core_offer} para ${c.target_audience} com etapas claras e responsabilidade definida.

${c.primary_cta}`,
  },
  checklist: {
    category: "educational",
    post_type: "carousel",
    name: () => "Checklist essencial",
    hook: (c) => `Checklist mínimo de ${c.niche}`,
    caption: (c) => `✅ CHECKLIST MÍNIMO PARA ${c.target_audience.toUpperCase()}

[ ] Você sabe onde está hoje em ${c.niche}?
[ ] Tem clareza de qual é o próximo passo?
[ ] Sabe o que NÃO entregar para terceiros?
[ ] Tem método ou está improvisando?
[ ] Mede o resultado de cada ação?

Se marcou menos de 3, ${c.core_offer} pode ajudar.

${c.primary_cta}`,
  },
  carrossel: {
    category: "educational",
    post_type: "carousel",
    name: () => "Carrossel autoridade",
    hook: (c) => `5 passos práticos em ${c.niche}`,
    caption: (c) => `🗂️ 5 PASSOS PARA ${c.target_audience.toUpperCase()}

1. Diagnóstico honesto.
2. Definir o objetivo real.
3. Aplicar ${c.core_offer} de forma faseada.
4. Medir indicadores certos.
5. Ajustar com frequência semanal.

É assim que ${c.company_name} entrega resultado em ${c.niche}.

${c.primary_cta}`,
  },
  reel_curto: {
    category: "engagement",
    post_type: "reels",
    name: () => "Reel curto de impacto",
    hook: (c) => `Pare tudo se você é ${c.target_audience}`,
    caption: (c) => `🎬 PARE TUDO

Se você é ${c.target_audience} e não tem clareza sobre ${c.core_offer}, está deixando dinheiro na mesa.

A ${c.company_name} resolve isso em poucas conversas.

${c.primary_cta}`,
  },
  gancho_rapido: {
    category: "engagement",
    post_type: "story",
    name: () => "Gancho rápido para Stories",
    hook: (c) => `Você comete esse erro em ${c.niche}?`,
    caption: (c) => `👀 ERRO COMUM

Muito ${c.target_audience} pula a etapa de diagnóstico e vai direto para a execução.

Resultado: gasta tempo, gasta dinheiro, e volta para a estaca zero.

Na ${c.company_name}, a gente faz o caminho ao contrário.

${c.primary_cta}`,
  },
  legenda_pronta: {
    category: "inspirational",
    post_type: "feed",
    name: () => "Legenda pronta de recomeço",
    hook: (c) => `Recomeço para ${c.target_audience}`,
    caption: (c) => `💚 RECOMEÇO COM MÉTODO

Já passou da hora de ${c.target_audience} parar de tentar resolver ${c.niche} sozinho.

A ${c.company_name} caminha junto, com ${c.core_offer} desenhado pra você.

Sempre dá tempo de recomeçar — desde que a próxima decisão seja melhor que a última.`,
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
];

/**
 * Gera os 12 templates dinâmicos derivados do contexto do perfil.
 * O caller deve usar `ctx.fingerprint` como chave de cache.
 */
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
