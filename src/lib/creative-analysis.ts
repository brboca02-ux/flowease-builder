 /**
  * Gera hashtags pertinentes à copy e categoria.
  */
export function generateHashtags(copy: string, category: string, includeVolumeVariations: boolean = true): string[] {
   const tags: string[] = [];
   const lower = (copy + " " + category).toLowerCase();
   
    // Dicionário estratégico baseado nos pilares solicitados
    const pillars = [
      { 
        keywords: ["mentalidade", "mindset", "sucesso", "desenvolvimento", "pessoal"], 
        tags: ["#mentalidade", "#mindsetdesucesso", "#desenvolvimentopessoal", "#foco", "#altaperformance"] 
      },
      { 
        keywords: ["negócios", "empreendedor", "gestão", "vendas", "empresa", "empresário"], 
        tags: ["#negocios", "#empreendedorismo", "#gestao", "#sucesso", "#liderança", "#estrategia"] 
      },
      { 
        keywords: ["finanças", "investimento", "dinheiro", "patrimônio", "ipva", "aluguel"], 
        tags: ["#financas", "#investimentos", "#liberdadefinanceira", "#patrimonio", "#educacaofinanceira"] 
      },
      { 
        keywords: ["estilo de vida", "lifestyle", "luxo", "viagem", "conquista"], 
        tags: ["#lifestyle", "#estilodevida", "#conquistas", "#sucessopessoal", "#vidadeluxo"] 
      },
      { 
        keywords: ["polêmica", "verdade", "dura", "chato", "opinião"], 
        tags: ["#verdadedura", "#opiniao", "#semfiltros", "#autoridade", "#disrupção"] 
      }
    ];

    pillars.forEach(p => {
      if (p.keywords.some(kw => lower.includes(kw))) {
        tags.push(...p.tags);
      }
    });

    // Fallback contextuais
    if (lower.includes("reels")) tags.push("#reels", "#viral", "#explorar", "#trend", "#conteudodigital");
    if (lower.includes("carrossel")) tags.push("#carrossel", "#dicas", "#educativo", "#marketingdeconteudo");

    // Volume variation logic (Broad, Medium, Niche)
    if (includeVolumeVariations) {
      const broadTags = ["#brasil", "#instagram", "#marketing", "#sucesso", "#negocios"];
      const mediumTags = ["#estrategia", "#autoridade", "#conteudo", "#engajamento"];
      
      // Select 2 broad and 2 medium randomly
      const selectedBroad = broadTags.sort(() => 0.5 - Math.random()).slice(0, 2);
      const selectedMedium = mediumTags.sort(() => 0.5 - Math.random()).slice(0, 2);
      
      tags.push(...selectedBroad, ...selectedMedium);
    }
 
   // Fallback se não achou nada
   if (tags.length < 8) {
     tags.push("#postnovo", "#brasil", "#conteudo", "#feed", "#instagram", "#marketing", "#sucesso", "#estratégia");
   }
 
  // Ensure range 8-15
  const uniqueTags = Array.from(new Set(tags));
  if (uniqueTags.length < 8) {
    const fillers = ["#postnovo", "#viraliza", "#feed", "#digital", "#socialmedia", "#crescimento"];
    for (const f of fillers) {
      if (uniqueTags.length >= 8) break;
      if (!uniqueTags.includes(f)) uniqueTags.push(f);
    }
  }
  
  return uniqueTags.slice(0, 15);
 }
 
 /**
  * Sugere uma pergunta de engajamento baseada no conteúdo.
  */
 export function suggestQuestion(copy: string): string {
  const lower = copy.toLowerCase();
  if (lower.includes("mentalidade") || lower.includes("mindset")) {
    return "E você, está disposto a pagar o preço pela sua mentalidade? Comenta aqui!";
  }
  if (lower.includes("negócios") || lower.includes("venda")) {
    return "Qual é o maior gargalo do seu negócio hoje? Me conta nos comentários.";
  }
  if (lower.includes("finanças") || lower.includes("investimento")) {
    return "Você prefere segurança ou rentabilidade? Quero saber sua opinião!";
  }
  if (lower.includes("polêmica") || lower.includes("verdade")) {
    return "Concorda ou discorda? A verdade dói, mas liberta. Comenta aí!";
  }

  const defaultQuestions = [
    "O que você acha disso? Comenta aqui!",
    "Já passou por algo parecido? Conta sua experiência.",
    "Faz sentido pra você? Me diz nos comentários.",
    "Você concorda? Quero saber sua opinião!",
  ];
  return defaultQuestions[copy.length % defaultQuestions.length];
 }
 
 /**
  * Sugere um CTA padrão.
  */
 export function suggestCTA(copy: string, objective?: 'authority' | 'sales' | 'social_proof' | 'polemic' | 'founder_native'): string {
  const lower = copy.toLowerCase();
  
  if (objective === 'authority') {
    return "🚀 Clique no link da bio e entre para o meu grupo exclusivo de mentorados.";
  }
  if (objective === 'sales') {
    return "🛒 Clique no link da bio e garanta sua vaga com desconto exclusivo agora!";
  }
  if (objective === 'social_proof') {
    return "📲 Chama no Direct e receba mais casos reais de sucesso como este.";
  }
   if (objective === 'polemic') {
     return "💬 Concorda ou discorda? A verdade dói, mas liberta. Comenta aí embaixo!";
   }
   if (objective === 'founder_native') {
     return "🎯 Me conta aqui: qual sua maior dor na operação hoje? Vamos debater nos comentários.";
   }

  const ctas = [
    "🚀 Clique no link da bio e entre para o próximo nível!",
    "💬 Comenta 'EU QUERO' se você está pronto para mudar.",
    "💾 Salve este post para nunca mais esquecer essa lição.",
    "📲 Chama no Direct se você quer meu acompanhamento individual.",
    "🎯 Compartilhe com quem precisa ouvir essa verdade hoje.",
  ];
  
  if (lower.includes("venda") || lower.includes("oferta")) return "🚀 Clique no link da bio e garanta sua vaga agora!";
  if (lower.includes("dica") || lower.includes("como")) return "✅ Salve este post para aplicar essas dicas no seu dia a dia.";
  
  return ctas[copy.length % ctas.length];
 }
 
export * from './creative-engine/engine';
export * from './creative-engine/validator';

import { OBJECTIVES, Objective } from "./objective-engine";

/**
 * Heurísticas de análise de criativo — Bloco 5 (Revisão Humana).
...
 */

/* ------------------------------------------------------------------ */
/* Regex / dicionários                                                 */
/* ------------------------------------------------------------------ */

const CTA_REGEX =
  /\b(comente|comenta|salve|salva|marque|marca|clique|clica|click|link na bio|compartilhe|compartilha|envia|envie|responda|responde|deixe seu|baixe|baixa|inscreva|inscreve|siga|acesse|acessa|garanta|garante|aproveite|aproveita|peça|peca|saiba|confira|confere|compre|compra|chame|chama|fale conosco|agende|agenda|cadastre|cadastra|solicite|solicita|reserve|reserva|participe|participa)\b/i;

const URGENCY_REGEX =
  /\b(agora|hoje|último|ultima|últimas|ultimas|últimos|ultimos|só hoje|so hoje|imperdível|imperdivel|tempo limitado|por tempo limitado|últimas vagas|ultimas vagas|vagas limitadas|acaba (em|hoje|amanhã|amanha)|corre|corra|não perca|nao perca|esgotando|fim de mês|fim de mes|expira|encerra|termina hoje|24h|48h)\b/i;

const PRICE_REGEX =
  /(r\$\s?\d+|\$\s?\d+|\d+%\s?(off|de\s?desconto)|grátis|gratis|free|de r?\$?\s?\d+\s?por\s?r?\$?\s?\d+|2x|3x|parcela|parcelad[oa])/i;

const BENEFIT_REGEX =
  /\b(você (vai|consegue|terá|tera|aprende)|aprend[ae]|descub[ra]|transforme|economi[ae]|ganhe|aumente|reduza|elimine|conquiste|domin[ae]|liberd[ae]|sucesso|resultado|fácil|facil|rápido|rapido|prático|pratico|sem (esforço|esforco|complicação|complicacao|burocracia)|garantido|comprovado|exclusivo|premium|profissional|especialist[ae])\b/i;

const OFFER_TYPES: Array<{ key: string; label: string; rx: RegExp }> = [
  { key: "discount", label: "Desconto", rx: /\b(\d+%\s?(off|de\s?desconto)|cupom|promo|promoção|promocao|liquidação|liquidacao|black\s?friday)\b/i },
  { key: "freebie", label: "Brinde / Grátis", rx: /\b(grátis|gratis|free|brinde|cortesia|de graça|de graca)\b/i },
  { key: "launch", label: "Lançamento", rx: /\b(lançamento|lancamento|novidade|novo|nova|estreia|chegou)\b/i },
  { key: "event", label: "Evento", rx: /\b(workshop|webinar|live|evento|aula|curso|palestra|encontro)\b/i },
  { key: "limited", label: "Edição limitada", rx: /\b(edição limitada|edicao limitada|limitad[oa]|exclusivo|coleção|colecao)\b/i },
  { key: "trial", label: "Teste / Demo", rx: /\b(teste grátis|teste gratis|trial|demo|experimente|degustação|degustacao)\b/i },
];

const HASHTAG_REGEX = /#\w+/g;

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export interface CreativeAnalysis {
  /** Score 0–100 — quanto maior, melhor. */
  score: number;
  scoreTone: "low" | "medium" | "high";
  /** CTA detectado (trecho exato), ou null. */
  cta: string | null;
  /** Oferta principal detectada (label legível), ou null. */
  offer: string | null;
  /** Tipo do criativo inferido (ex: Promoção, Educativo, Inspiracional…). */
  creativeType: string;
  /** Lista curta de problemas detectados (para o drawer). */
  alerts: string[];
  /** Sugestões acionáveis para melhorar. */
  suggestions: string[];
  /** Sub-pontuações (debug / UI futura). */
  breakdown: {
    cta: number;
    length: number;
    benefit: number;
    urgency: number;
    offer: number;
  };
}

/* ------------------------------------------------------------------ */
/* Análise                                                             */
/* ------------------------------------------------------------------ */

 export function analyzeCreative(copy: string, category?: string): CreativeAnalysis {
   const text = (copy ?? "").trim();
   const lower = text.toLowerCase();
   const len = text.length;
 
   // Heurística extra para Infinda Digital
   const isMarketContent = /\b(nicho|mercado|tam|sam|som|oportunidade|demanda|crescimento|concorrência|concorrencia|local)\b/i.test(lower);
   const isPresenceContent = /\b(site|presença digital|autoridade|redes sociais|tráfego pago|identidade visual|logo|crm)\b/i.test(lower);
 
   // --- Extração ---
   const ctaMatch = text.match(CTA_REGEX);
   const cta = ctaMatch ? ctaMatch[0] : null;
 
   const offerHit = OFFER_TYPES.find((o) => o.rx.test(lower));
   const priceHit = PRICE_REGEX.test(lower);
   const offer = offerHit?.label ?? (priceHit ? "Preço / Condição" : null);
 
   const hasUrgency = URGENCY_REGEX.test(lower);
   const hasBenefit = BENEFIT_REGEX.test(lower);
 
   // --- Sub-scores (cada um 0..máx) ---
   // CTA: 25
   const ctaScore = cta ? 25 : 0;
   // Length: 20
   let lengthScore = 0;
   if (len >= 120 && len <= 600) lengthScore = 20;
   else if (len >= 80) lengthScore = 10;
   
   // Benefit: 20
   const benefitScore = hasBenefit ? 20 : 0;
   // Urgency: 10
   const urgencyScore = hasUrgency ? 10 : 0;
   // Offer / preço: 10
   const offerScore = offer ? 10 : 0;
   
   // Infinda Strategy Score: 15 (Sinais de mercado ou presença digital)
   const strategyScore = (isMarketContent || isPresenceContent) ? 15 : 0;
 
    const score = Math.max(
      10,
      Math.min(
        100,
        ctaScore + lengthScore + benefitScore + urgencyScore + offerScore + strategyScore,
      )
    );

  const scoreTone: CreativeAnalysis["scoreTone"] =
    score < 50 ? "low" : score < 75 ? "medium" : "high";

  // --- Alertas (problemas) ---
  const alerts: string[] = [];
  if (!cta) alerts.push("Sem CTA explícito");
  if (len < 80) alerts.push("Copy curta demais (<80 chars)");
  if (len > 1200) alerts.push("Copy longa demais (>1200 chars)");
  if (!offer) alerts.push("Oferta / proposta de valor não detectada");
  if (!hasUrgency) alerts.push("Sem gatilho de urgência");

  // --- Sugestões (acionáveis, mais "humanas" que os alertas) ---
  const suggestions: string[] = [];
  if (!cta) suggestions.push('Adicione um CTA claro: "garanta o seu", "clique no link", "comente AQUI".');
  if (len < 80) suggestions.push("Expanda a copy: contexto + benefício + CTA (mín. 120 chars).");
  if (!hasBenefit) suggestions.push("Inclua um benefício direto para o leitor (o que ele ganha?).");
  if (!hasUrgency) suggestions.push("Adicione urgência: prazo, vagas limitadas, válido só hoje.");
  if (!offer) suggestions.push("Deixe a oferta explícita: desconto, brinde, condição especial.");
  if (text.replace(HASHTAG_REGEX, "").trim().length < 60)
    suggestions.push("A copy depende muito de hashtags — escreva mais corpo de texto.");

  // --- Tipo do criativo (inferido) ---
  const creativeType = inferCreativeType({ category, offerKey: offerHit?.key, hasUrgency, hasBenefit, lower });

  return {
    score,
    scoreTone,
    cta,
    offer,
    creativeType,
    alerts,
    suggestions,
    breakdown: {
      cta: ctaScore,
      length: lengthScore,
      benefit: benefitScore,
      urgency: urgencyScore,
      offer: offerScore,
    },
  };
}

function inferCreativeType(args: {
  category?: string;
  offerKey?: string;
  hasUrgency: boolean;
  hasBenefit: boolean;
  lower: string;
}): string {
  const { category, offerKey, hasUrgency, hasBenefit, lower } = args;
  if (offerKey === "event") return "Evento";
  if (offerKey === "launch") return "Lançamento";
  if (offerKey === "discount" || offerKey === "freebie" || hasUrgency) return "Promoção";
  if (/\b(case|depoimento|cliente|história|historia|antes e depois)\b/i.test(lower))
    return "Prova social";
  if (/\b(dica|como|aprenda|passo a passo|tutorial|guia)\b/i.test(lower))
    return "Educativo";
  if (/\b(motiv|inspir|acredite|você consegue|voce consegue|sonh[oae])\b/i.test(lower))
    return "Inspiracional";
  if (hasBenefit) return "Conteúdo de valor";
  if (category && category !== "Geral") return category;
  return "Conteúdo geral";
}

/* ------------------------------------------------------------------ */
/* Validação para "Aprovar e Agendar"                                  */
/* ------------------------------------------------------------------ */

export interface ApprovalValidation {
  ok: boolean;
  reasons: string[];
}

export function validateForApproval(copy: string): ApprovalValidation {
  const text = (copy ?? "").trim();
  const reasons: string[] = [];
  if (text.length < 80) reasons.push("Copy precisa ter pelo menos 80 caracteres.");
  if (!CTA_REGEX.test(text)) reasons.push("Adicione um CTA claro antes de aprovar.");
  return { ok: reasons.length === 0, reasons };
}

/* ------------------------------------------------------------------ */
/* "Melhorar copy" — mock determinístico (sem IA real)                 */
/* ------------------------------------------------------------------ */

export function improveCopyHeuristic(copy: string): string {
  let out = (copy ?? "").trim();
  if (!out) return out;

  const a = analyzeCreative(out);

  // Garante quebra dupla antes de adicionar bloco final.
  const tail: string[] = [];

  if (!a.cta) tail.push("👉 Garanta o seu agora — clique no link da bio.");
  if (!a.offer) tail.push("✨ Condição especial por tempo limitado.");
  if (!a.breakdown.urgency) tail.push("⏳ Últimas vagas / últimas unidades disponíveis hoje.");
  if (!a.breakdown.benefit)
    tail.push("✅ Resultado prático, sem complicação — pensado para você.");

  if (out.length < 120) {
    // Expande mantendo o original
    out = `${out}\n\n${tail.join(" ")}`.trim();
  } else if (tail.length) {
    out = `${out}\n\n${tail.join(" ")}`.trim();
  }

  return out;
}

/* ------------------------------------------------------------------ */
/* Variação A/B — gera segunda versão simples                          */
/* ------------------------------------------------------------------ */

export function buildVariation(copy: string): string {
  const text = (copy ?? "").trim();
  if (!text) return text;

  const a = analyzeCreative(text);
  const lines = text.split(/\n+/).filter(Boolean);
  const first = lines[0] ?? text;
  const rest = lines.slice(1).join("\n").trim();

  const altHook =
    /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9]/.test(first) && first.length < 80
      ? first.toUpperCase()
      : `🚀 ${first}`;

  const ctaLine = a.cta
    ? "👉 Comente AQUI o que achou — quero saber sua opinião."
    : "👉 Quer saber mais? Comenta AQUI ou chama no direct.";

  return [altHook, rest, ctaLine].filter(Boolean).join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Regeneração — produz uma nova copy com hook/estrutura diferentes    */
/* (mock determinístico, sem chamar IA real).                          */
/* ------------------------------------------------------------------ */

const HOOKS = [
  "🔥 Atenção:",
  "⚡ Pare tudo e leia isso:",
  "🚀 Novidade que muda o jogo —",
  "💡 Você sabia disso?",
  "✨ Spoiler:",
  "🎯 Direto ao ponto —",
];

const CLOSERS = [
  "👉 Garanta o seu agora — link na bio.",
  "⏳ Últimas vagas / unidades — não fica pra depois.",
  "💬 Comente AQUI sua dúvida que respondo na hora.",
  "📲 Chama no direct e a gente te mostra como aplicar.",
  "✅ Aproveite enquanto a condição está no ar.",
];

function pickRotating<T>(arr: T[], seed: number): T {
  const idx = ((seed % arr.length) + arr.length) % arr.length;
  return arr[idx];
}

/**
 * Gera uma nova versão da copy alterando hook + reforço final, mantendo
 * o miolo do conteúdo. Usa um seed (ex: contador de regenerações) para
 * variar a saída a cada chamada sucessiva, sem ser totalmente aleatório.
 * Agora aceita uma instrução opcional para guiar o fallback local.
 */
export function regenerateCopy(copy: string, seed: number, instruction?: string, objective?: Objective): string {
  const text = (copy ?? "").trim();
  if (!text) return text;

  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  // Considera "hook" a primeira linha curta (até ~80 chars).
  const hasHook = lines.length > 0 && lines[0].length <= 80;
  const body = hasHook ? lines.slice(1) : lines;

  // Se houver instrução, tentamos incorporar no hook ou no miolo de forma simples
  const useInstruction = instruction && instruction.trim().length > 3;
  
  let newHook = objective ? pickRotating(OBJECTIVES[objective].hooks, seed) : pickRotating(HOOKS, seed);
  if (useInstruction) {
    // Se instrução for curta, usa como prefixo do hook. Se longa, substitui.
    const instr = instruction!.trim();
    if (instr.length < 50) {
      newHook = `${newHook} ${instr}`;
    } else {
      newHook = `🎯 Foco: ${instr}`;
    }
  }

  const closer = objective ? pickRotating(OBJECTIVES[objective].ctas, seed + 1) : pickRotating(CLOSERS, seed + 1);

  // Garante body não está vazio — usa o texto original se for o caso.
  const bodyText = body.join("\n\n").trim() || text;

  // Evita duplicar closer se o texto já termina com o mesmo.
  const alreadyHasCloser = bodyText.toLowerCase().includes(closer.toLowerCase().slice(0, 18));

  return [newHook, bodyText, alreadyHasCloser ? null : closer]
    .filter(Boolean)
    .join("\n\n");
}

/* ------------------------------------------------------------------ */
/* Auto-prompt — quando o criativo não tem prompt original             */
/* ------------------------------------------------------------------ */

export function buildAutoPrompt(args: {
  copy: string;
  category?: string;
  format?: string;
  title?: string;
}): string {
  const { copy, category, format, title } = args;
  const a = analyzeCreative(copy ?? "", category);

  const lines = [
    `Criar criativo ${format ?? "Instagram Feed"} (1:1) com identidade visual coesa, hierarquia clara e legibilidade premium. PT-BR, sem watermarks, sem lorem ipsum.`,
    title ? `Título de referência: "${title.trim()}".` : null,
    `Tipo: ${a.creativeType}.`,
    a.offer ? `Oferta principal: ${a.offer}.` : null,
    a.cta ? `CTA presente na copy: "${a.cta}".` : `Sugestão de CTA: "garanta agora", "clique no link da bio".`,
    `Tom: profissional, alto impacto, persuasivo.`,
    `Foco visual: destacar headline + benefício, manter respiro tipográfico, contraste alto.`,
  ].filter(Boolean) as string[];

  return lines.join("\n");
}
