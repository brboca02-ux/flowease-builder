export const HOOKS = {
  juridico: [
    "Você sabia que {dor} pode ser resolvido mais rápido do que parece?",
    "O erro que muita gente com {dor} comete sem perceber.",
    "Antes de aceitar qualquer acordo sobre {dor}, veja isso.",
    "3 direitos que você tem se estiver enfrentando {dor}.",
    "A verdade sobre {dor} que ninguém te conta.",
  ],
  financeiro: [
    "Como sair de {dor} sem comprometer todo o seu orçamento.",
    "O segredo para vencer {dor} e voltar a ter paz financeira.",
    "Pare de perder dinheiro com {dor} hoje mesmo.",
    "A estratégia definitiva para quem sofre com {dor}.",
    "Se você tem {dor}, este vídeo foi feito para você.",
  ],
  geral: [
    "O guia rápido para resolver {dor} de uma vez por todas.",
    "Por que {dor} ainda é um problema para você?",
    "A solução que você buscava para {dor} está aqui.",
    "Pare de sofrer com {dor} com este passo a passo.",
    "O que ninguém te diz sobre como superar {dor}.",
  ]
};

export const CTAS = {
  conversao: [
    "Clique no link da bio e agende uma consultoria agora.",
    "Chame no Direct para uma análise gratuita do seu caso.",
    "Toque no botão 'Saiba Mais' e garanta sua vaga.",
    "Responda 'QUERO' nos comentários que eu te envio o link.",
    "Acesse nosso site para ver a oferta completa.",
  ],
  engajamento: [
    "Gostou da dica? Salve para não esquecer!",
    "Marque alguém que precisa saber disso.",
    "Deixe sua dúvida nos comentários que eu respondo.",
    "Compartilhe nos seus stories e ajude mais pessoas.",
    "Qual sua opinião sobre isso? Comenta aqui embaixo.",
  ],
};

export const FORMULAS = {
  pas: {
    name: "PAS (Problema, Agitação, Solução)",
    structure: ["hook", "agitation", "solution", "cta"],
    build: (data: any) => {
      const hook = data.hook.replace("{dor}", data.pain).replace("{problema}", data.pain);
      const agitation = `Muita gente tenta resolver ${data.pain} do jeito errado e acaba piorando a situação, gerando ainda mais estresse e perda de tempo.`;
      const solution = `A boa notícia é que existe um método testado para ${data.offer} que resolve isso de forma definitiva e segura.`;
      return { hook, body: `${agitation}\n\n${solution}`, cta: data.cta };
    }
  },
  aida: {
    name: "AIDA (Atenção, Interesse, Desejo, Ação)",
    structure: ["hook", "interest", "desire", "cta"],
    build: (data: any) => {
      const hook = data.hook.replace("{dor}", data.pain).replace("{problema}", data.pain);
      const interest = `Você já percebeu como ${data.pain} afeta seu dia a dia e impede você de alcançar seus objetivos?`;
      const desire = `Com ${data.offer}, você retoma o controle e conquista a tranquilidade que merece, com resultados comprovados.`;
      return { hook, body: `${interest}\n\n${desire}`, cta: data.cta };
    }
  },
  myth_truth: {
    name: "Mito vs Verdade",
    structure: ["hook", "myth", "truth", "cta"],
    build: (data: any) => {
      const hook = `Mito ou Verdade: ${data.pain}?`;
      const myth = `Mito: Muitas pessoas acreditam que ${data.pain} não tem solução ou demora anos para resolver.`;
      const truth = `Verdade: Com a estratégia certa de ${data.offer}, é possível ter resultados em poucos dias.`;
      return { hook, body: `${myth}\n\n${truth}`, cta: data.cta };
    }
  }
};

export interface CreativeOptions {
  niche: string;
  pain: string;
  offer: string;
  tone: string;
  format: string;
  goal: string;
  formula?: keyof typeof FORMULAS;
}

export function generateCreativeDeterministic(options: CreativeOptions) {
  const nicheHooks = HOOKS[options.niche as keyof typeof HOOKS] || HOOKS.geral;
  const goalCtas = CTAS[options.goal as keyof typeof CTAS] || CTAS.engajamento;
  
  const formulaKey = options.formula || 'pas';
  const formula = FORMULAS[formulaKey];
  
  // Deterministic random (can be replaced by specific indices for variations)
  const hook = nicheHooks[Math.floor(Math.random() * nicheHooks.length)];
  const cta = goalCtas[Math.floor(Math.random() * goalCtas.length)];
  
  const result = formula.build({
    hook,
    cta,
    pain: options.pain,
    offer: options.offer
  });
  
  return {
    ...result,
    formula: formula.name,
    visual_suggestion: `Cena mostrando uma pessoa lidando com ${options.pain} e depois encontrando alívio com ${options.offer}. Cores no tom ${options.tone}.`,
    hashtags: [`#${options.niche}`, `#${options.goal}`, `#marketingdigital`, `#copywriting`],
    quality_score: 85 // High score for deterministic templates
  };
}
