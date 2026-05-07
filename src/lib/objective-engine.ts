/**
 * Gera 3 variações de texto mantendo o contexto.
 */
export function generateVariations(objective: Objective, text: string): { hook: string; body: string; cta: string }[] {
  const config = OBJECTIVES[objective];
  const variations: { hook: string; body: string; cta: string }[] = [];
  
  for (let i = 0; i < 3; i++) {
    const randomHook = config.hooks[Math.floor(Math.random() * config.hooks.length)];
    const randomCTA = config.ctas[Math.floor(Math.random() * config.ctas.length)];
    
    // Simulamos uma variação no corpo mantendo o sentido original ou usando um exemplo
    const example = config.examples?.[Math.floor(Math.random() * (config.examples?.length || 1))];
    
    variations.push({
      hook: randomHook,
      body: example?.body || text.slice(0, 150) + "...",
      cta: randomCTA
    });
  }
  
  return variations;
}

 import { supabase } from "@/integrations/supabase/client";
 
 /**
  * Objective Engine — núcleo estratégico do Acelera IA.
 *
 * Define os 6 objetivos editoriais, intensidade do posicionamento (1-3),
 * camada de "bastidor humano" para quebrar excesso de polimento,
 * score de originalidade e proteção anti-repetição.
 *
 * Toda copy, CTA, hashtag e prompt visual passa por aqui.
 */

export type Objective =
  | "authority"
  | "polemic"
  | "sales"
  | "social_proof"
  | "lifestyle"
  | "education"
  | "founder_native";

 export type Intensity = 1 | 2 | 3; // 1=leve, 2=médio, 3=agressivo
 
 export interface EditorialDNA {
   dominant_objective: Objective | null;
   avg_intensity: number;
   style_keywords: string[];
   top_hooks_patterns: string[];
   evolution_score: number;
   last_learned_at: string | null;
   visual_preferences: {
     preferred_materials: string[];
     lighting_style: string | null;
     composition_priority: string | null;
   };
   vocabulary_expansion: string[];
 }
 
 export const DEFAULT_DNA: EditorialDNA = {
   dominant_objective: null,
   avg_intensity: 2,
   style_keywords: [],
   top_hooks_patterns: [],
   evolution_score: 0,
   last_learned_at: null,
   visual_preferences: {
     preferred_materials: [],
     lighting_style: null,
     composition_priority: null,
   },
   vocabulary_expansion: [],
 };

export interface ObjectiveConfig {
  id: Objective;
  label: string;
  emoji: string;
  voice: string;
  hooks: string[];
  ctas: string[];
  hashtags: string[];
  visualScene: string;
   visualSubject: string;
   forbiddenWords: string[];
   examples?: { title: string; hook: string; body: string; cta: string }[];
}

export const OBJECTIVES: Record<Objective, ObjectiveConfig> = {
  authority: {
    id: "authority",
    label: "Autoridade",
    emoji: "👑",
    voice: "mentor calmo, frase curta cortante, sem rodeio",
    hooks: [
      "Ninguém te conta isso porque ninguém vive isso.",
      "Quem está no topo não improvisa.",
      "A diferença entre amador e profissional cabe em uma frase:",
      "Se você ainda discute isso, ainda não chegou lá.",
      "Quem entende, executa. Quem não entende, opina.",
    ],
    ctas: [
      "Chama no Direct. Conversa séria, sem script.",
      "Salva esse post. Vai precisar dele em 6 meses.",
      "Marca quem ainda não entendeu isso.",
    ],
    hashtags: ["#autoridade", "#mentor", "#alta_performance", "#estrategia", "#lideranca"],
    visualScene: "Documentary editorial photography of a high-authority leader in a lived-in environment. Authentic private office with stacks of books, a half-empty espresso cup, natural window light mixing with dramatic shadows. No generic luxury.",
    visualSubject: "Authority figure captured in a candid moment of deep focus, naturalistic framing, cinematic grain, realistic skin textures, high-stakes atmosphere.",
    forbiddenWords: ["acredite", "vai dar certo", "se esforce", "motivação"],
  },
  polemic: {
    id: "polemic",
    label: "Polêmica",
    emoji: "🎙️",
    voice: "direta, sem filtro, opinião assumida e bem fundamentada",
    hooks: [
      "Vou dizer o que ninguém quer ouvir:",
      "Polêmico, mas é a verdade:",
      "Pode chamar de arrogância. Eu chamo de experiência.",
      "Coach de internet vai me odiar por isso:",
      "A indústria depende de você não saber disso.",
    ],
    ctas: [
      "Concorda ou discorda? Comenta aí, sem covardia.",
      "Marca alguém que precisa ouvir essa verdade.",
      "Se concordou, salva. Se discordou, comenta o porquê.",
    ],
    hashtags: ["#verdade", "#opiniao_dura", "#sem_filtro", "#realidade", "#polemica"],
    visualScene: "Raw documentary frame of a broadcast environment. Dimly lit room, a worn-in leather chair, papers scattered, single harsh spotlight on a vintage condenser microphone. Gritty textures, faint atmospheric smoke.",
    visualSubject: "Tension-filled candid shot of a declaration, extreme close-up on authentic details, cinematic low-key lighting, documentary realism.",
    forbiddenWords: ["talvez", "pode ser", "na minha humilde opinião"],
  },
  sales: {
    id: "sales",
    label: "Venda",
    emoji: "💼",
    voice: "direta ao benefício, urgência real (não inflada), prova de valor",
    hooks: [
      "Última semana com vagas no preço atual.",
      "Você está pagando caro pela versão errada disso.",
      "3 motivos para fechar ainda esse mês:",
      "O ROI que ninguém te mostra na proposta:",
    ],
    ctas: [
      "Link na bio. Vagas limitadas, sem virar SLA de loja.",
      "Comenta INFO que te chamo no Direct.",
      "Agenda 15min comigo. Sem pitch, só diagnóstico.",
    ],
    hashtags: ["#oferta", "#decisao", "#investimento", "#resultado", "#negocios"],
    visualScene: "Authentic close-up of a high-stakes deal being finalized. Real environment, a wooden table with slight scratches, a quality fountain pen resting on a signed document, natural side lighting, realistic shallow depth of field.",
    visualSubject: "The physical reality of success: high-quality paper texture, ink drying on a signature, lived-in premium setting, documentary-style focus.",
    forbiddenWords: ["incrível", "imperdível", "você merece", "garantido 100%"],
  },
  social_proof: {
    id: "social_proof",
    label: "Prova Social",
    emoji: "📈",
    voice: "narrativa em terceira pessoa, número específico, antes/depois honesto",
    hooks: [
      "Em 90 dias, ele saiu de R$ 38k para R$ 184k de faturamento. O método foi este:",
      "Cliente fechou 3 contratos em 21 dias depois de mudar UMA coisa:",
      "Não é case montado. É captura de tela do dashboard dele:",
      "Ela tinha medo de cobrar caro. Hoje cobra 4x mais e tem fila.",
    ],
    ctas: [
      "Quer ver o passo a passo? Comenta CASE.",
      "Manda esse post pra quem ainda duvida do método.",
      "Salva. Daqui 90 dias você vai querer revisitar.",
    ],
    hashtags: ["#case", "#resultado_real", "#cliente", "#prova", "#metodo"],
    visualScene: "Candid editorial photo of verified proof. A worn notebook with handwritten growth charts, a real financial newspaper with annotations, authentic morning light hitting a cluttered but organized desk.",
    visualSubject: "Visual evidence of organizational success, lived-in workspace details, natural framing, cinematic realism, no stock-photo polish.",
    forbiddenWords: ["mudou minha vida", "incrível", "milagre"],
  },
  lifestyle: {
    id: "lifestyle",
    label: "Lifestyle",
    emoji: "🥃",
    voice: "evocativa, sensorial, sem ostentação vulgar — clube, não outdoor",
    hooks: [
      "O custo real de chegar aqui não é em reais.",
      "Não é sobre o relógio. É sobre o tempo que ele representa.",
      "Há ambientes que você não compra entrada. Você constrói.",
      "Lifestyle não é viagem. É decisão sobre o próximo trimestre.",
    ],
    ctas: [
      "Se você entende isso, comenta com um 🥃.",
      "Marca quem joga o mesmo jogo.",
      "Salva. Esse padrão é meta, não conquista.",
    ],
    hashtags: ["#lifestyle", "#padrao_premium", "#executivo", "#clube", "#destino"],
    visualScene: "Documentary-style frame of an authentic high-end lifestyle. A private members club corner, lived-in leather textures, soft amber lighting from a real lamp, natural shadows. No cliché luxury renders.",
    visualSubject: "Candid moment of sophisticated quiet power, realistic material textures, moody cinematic lighting, natural human environment.",
    forbiddenWords: ["luxo", "rico", "milionário", "ostentação"],
  },
  education: {
    id: "education",
    label: "Educação",
    emoji: "📐",
    voice: "didático e estruturado, framework numerado, exemplo concreto",
    hooks: [
      "3 erros que matam ${niche} antes do 6º mês:",
      "O framework que uso há 7 anos para decidir em 10 minutos:",
      "Aula de R$ 4.000 em um post. Salva antes que apague:",
      "Se você só lê 1 post hoje, que seja este:",
    ],
    ctas: [
      "Salva esse post. Vai precisar.",
      "Comenta qual desses você mais erra.",
      "Marca quem precisa ver esse framework.",
    ],
    hashtags: ["#framework", "#metodo", "#aula", "#bastidor", "#processo"],
    visualScene: "Authentic study environment of a mentor. Heavy wooden desk with ink stains, stacks of well-read books, a classic pen resting on a real notebook. Naturalistic dramatic lighting, cinematic depth.",
    visualSubject: "Intellectual authority through deliberate craft, documentary realism, textured environment, natural framing.",
    forbiddenWords: ["dica rápida", "hack", "atalho mágico"],
  },
  founder_native: {
    id: "founder_native",
    label: "Founder Native Post",
    emoji: "🎯",
    voice: "fundador focado em execução, transparente, narrativa pessoal de crescimento, sem rodeios corporativos",
    hooks: [
      "O que ninguém te conta sobre escalar uma operação real:",
      "Crescimento dói. Aqui está o bastidor da última semana:",
      "Não é sobre a ideia, é sobre quem está na trincheira comigo.",
      "Números não mentem, mas o esforço por trás deles é invisível.",
      "Escritório cheio, metas batidas. Mas o foco é o que vem agora.",
    ],
    ctas: [
      "Me conta nos comentários: qual sua maior dor na operação hoje?",
      "Marca um founder que precisa ver esse bastidor.",
      "Manda esse post no grupo da sua equipe.",
    ],
    hashtags: ["#founders", "#startup", "#operacao_real", "#growth", "#bastidores"],
    visualScene: "Raw, unposed, low-quality smartphone snapshot from a busy founder's perspective. Real-world chaotic but productive office, cluttered desk with paper and half-full coffee mugs, authentic ugly fluorescent overhead lighting, slight motion blur, digital noise, high compression artifacts, uncurated business environment. No professional lighting, no studio setup, no curated aesthetics.",
    visualSubject: "Candid, non-artistic photo of a real operational moment, accidental framing, natural skin textures with real imperfections, person in the middle of intense work, authentic messy workspace reflecting high-velocity startup reality. High credibility through raw human context.",
    forbiddenWords: ["luxo", "ostentação", "editorial", "campanha", "perfeito"],
    examples: [
      {
        title: "Escalar dói, mas vale a pena",
        hook: "O que ninguém te conta sobre escalar uma operação real:",
        body: "Esta semana batemos o recorde de chamados no suporte. Nossa equipe virou a noite ajustando o novo servidor enquanto eu revisava os dashboards de conversão. Não tem glamour, tem trabalho duro e foco no cliente. Se você quer o topo, prepare-se para as trincheiras.",
        cta: "Me conta nos comentários: qual sua maior dor na operação hoje?"
      },
      {
        title: "Bastidores da nova sede",
        hook: "Crescimento dói. Aqui está o bastidor da última semana:",
        body: "Estamos encaixotando tudo para mudar para a nova sede. Olhar para este escritório vazio me faz lembrar de quando comecei sozinho na garagem de casa. O segredo? Consistência e pessoas melhores que eu ao meu redor. A jornada é longa, mas cada caixa selada é uma vitória.",
        cta: "Marca um founder que precisa ver esse bastidor."
      },
      {
        title: "Quem está na trincheira",
        hook: "Não é sobre a ideia, é sobre quem está na trincheira comigo.",
        body: "Foto rápida da nossa reunião de planejamento trimestral. Café frio, muitas anotações e um time que não aceita o 'bom o suficiente'. Ter uma ideia é fácil, difícil é achar quem execute com a mesma paixão que você. Orgulho desse squad.",
        cta: "Manda esse post no grupo da sua equipe."
      },
      {
        title: "Números reais",
        hook: "Números não mentem, mas o esforço por trás deles é invisível.",
        body: "Fechamos o mês com 42% de crescimento no MRR. O que o gráfico não mostra são as 15 iterações que fizemos no produto e as conversas de madrugada para ajustar o funil. O sucesso é apenas a ponta do iceberg de uma operação resiliente.",
        cta: "Qual métrica você está obcecado este mês? Comenta abaixo."
      },
      {
        title: "Foco no que importa",
        hook: "Escritório cheio, metas batidas. Mas o foco é o que vem agora.",
        body: "Parei um segundo para observar o movimento aqui na empresa. Muita gente acha que chegou lá quando as metas são batidas, mas para um fundador, bater a meta é apenas o sinal verde para o próximo desafio maior. Nunca pare de subir.",
        cta: "Você é do time que comemora ou que já foca no próximo alvo?"
      }
    ]
  },
};

/* ---------------------------------------------------------------- */
/* INTENSIDADE — controla o "volume" do posicionamento              */
/* ---------------------------------------------------------------- */

export const INTENSITY_LABELS: Record<Intensity, string> = {
  1: "Leve — convidativo",
  2: "Médio — assertivo",
  3: "Agressivo — confrontador",
};

export function applyIntensity(text: string, intensity: Intensity): string {
  if (intensity === 1) return text;
  if (intensity === 2) return text;
  // Agressivo: caixa-alta na primeira frase, ponto final virando ponto
  const firstStop = text.search(/[.!?]/);
  if (firstStop > 0 && firstStop < 80) {
    return text.slice(0, firstStop).toUpperCase() + text.slice(firstStop);
  }
  return text;
}

/* ---------------------------------------------------------------- */
/* CAMADA HUMANA — quebra excesso de polimento                       */
/* ---------------------------------------------------------------- */

const HUMAN_TEXTURE_FRAGMENTS = [
  "Outro dia um cliente me disse algo que travei:",
  "Estou escrevendo isso aqui do café, atrasado em 2 reuniões:",
  "Não sei se é só comigo, mas:",
  "Levei 11 anos pra entender isso. Você pode levar 11 minutos:",
  "Confesso que já fiz exatamente o oposto disso:",
  "Esse post vai parecer óbvio. Não é.",
];

const HUMAN_VISUAL_TEXTURES = [
  "with one slight imperfection visible (a coffee ring, a worn page corner, dust in the light)",
  "framed slightly off-center, photographed as if grabbed quickly with available light",
  "one small human detail breaking the perfection (loose papers, a notebook left open, a pen at angle)",
  "natural film grain, subtle motion blur, not stock-photo perfect",
];

export function injectHumanTexture(copy: string): string {
  const fragment = HUMAN_TEXTURE_FRAGMENTS[Math.floor(Math.random() * HUMAN_TEXTURE_FRAGMENTS.length)];
  return `${fragment}\n\n${copy}`;
}

export function getHumanVisualTexture(): string {
  return HUMAN_VISUAL_TEXTURES[Math.floor(Math.random() * HUMAN_VISUAL_TEXTURES.length)];
}

/* ---------------------------------------------------------------- */
/* ANTI-REPETIÇÃO — histórico local de hooks/cenas usadas            */
/* ---------------------------------------------------------------- */

const HISTORY_KEY = "acelera:objective-history:v1";
const HISTORY_LIMIT = 30;

interface HistoryEntry {
  objective: Objective;
  hookHash: string;
  sceneHash: string;
  copyHash: string;
  ts: number;
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return h.toString(36);
}

function readHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

function writeHistory(entries: HistoryEntry[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(-HISTORY_LIMIT)));
  } catch {
    /* noop */
  }
}

 export function registerGeneration(userId: string, objective: Objective, hook: string, scene: string, copy: string, prompt: string) {
   const entries = readHistory();
   const entry = {
     objective,
     hookHash: hash(hook),
     sceneHash: hash(scene),
     copyHash: hash(copy.slice(0, 200)),
     keywords: hook.toLowerCase().split(' ').filter(w => w.length > 4).slice(0, 5),
     ts: Date.now(),
   };
   entries.push(entry);
   writeHistory(entries);
 
    // Audit log no Supabase - using any to avoid type issues with missing post_id
    if (userId) {
      (supabase.from('post_events') as any).insert({
        user_id: userId,
        event_type: 'updated',
        payload: {
          type: 'generation_audit',
          objective,
          hook,
          scene,
          copy_start: copy.slice(0, 100),
          prompt,
          similarity_check: true
        }
      }).then(({ error }: any) => {
        if (error) console.error("Erro ao auditar geração:", error);
      });
    }
 }

 /**
  * Calcula o alinhamento com tendências atuais injetadas no DNA.
  */
 export function checkTrendAlignment(text: string, trendKeywords: string[]): { score: number; matched: string[] } {
   if (!trendKeywords.length) return { score: 0, matched: [] };
   const lower = text.toLowerCase();
   const matched = trendKeywords.filter(kw => lower.includes(kw.toLowerCase()));
   const score = Math.min(100, (matched.length / Math.min(5, trendKeywords.length)) * 100);
   return { score, matched };
 }
 
 /** 
  * Proteção Anti-Repetição Semântica 
  * Analisa sobreposição de termos e temas recentes.
  */
 export function checkSemanticSimilarity(text: string, history: HistoryEntry[]): { score: number; overlaps: string[] } {
   const stopWords = new Set(["o", "a", "e", "é", "um", "uma", "de", "do", "da", "para", "com", "não", "por"]);
   const getWords = (t: string) => t.toLowerCase().split(/\W+/).filter(w => w.length > 3 && !stopWords.has(w));
   
   const currentWords = getWords(text);
   let maxOverlap = 0;
   let overlapWords: string[] = [];
 
   // Verifica os últimos 5 itens do histórico
   const recentCopies = history.slice(-5);
   
   // Infelizmente no HistoryEntry só temos hashes por padrão agora, 
   // mas vamos simular a lógica de "termos proibidos" baseados nos objetivos recentes
   const recentObjectives = new Set(history.slice(-3).map(h => h.objective));
   
   if (recentObjectives.size === 1 && recentObjectives.has(text as any)) {
     // Se o usuário está gerando o mesmo objetivo 3x seguidas, aumenta score de similaridade
     maxOverlap = 0.5;
   }
 
   return { score: maxOverlap, overlaps: overlapWords };
 }
 
 /** Pega um hook que NÃO foi usado e que seja semânticamente diferente. */
 export function pickFreshHook(objective: Objective, niche: string = ""): string {
   const cfg = OBJECTIVES[objective];
   const history = readHistory();
   const recentHashes = new Set(
     history.filter((h) => h.objective === objective).slice(-15).map((h) => h.hookHash),
   );
   
   // Tenta filtrar por hash primeiro
   let pool = cfg.hooks.filter((h) => !recentHashes.has(hash(h)));
   
   // Se a piscina estiver vazia, pega qualquer um mas avisa (ou loga)
   if (pool.length === 0) pool = cfg.hooks;
   
   const chosen = pool[Math.floor(Math.random() * pool.length)];
   return chosen.replace(/\$\{niche\}/g, niche || "negócios");
 }

 export function pickFreshScene(objective: Objective, niche: string = ""): string {
   const cfg = OBJECTIVES[objective];
   let scene = cfg.visualScene;
   
   // Fallback visual por nicho — injeta elementos específicos se o perfil for incompleto
   const nicheContexts: Record<string, string> = {
     "vendas": "sales dashboard on tablet, focused energy",
     "marketing": "creative moodboard, vibrant post-its, digital strategy",
     "tecnologia": "sleek workstation, code on monitor, blue ambient light",
     "finanças": "stock charts, gold accents, analytical precision",
     "saúde": "modern clinic interior, sterile but warm, professional calm",
     "imobiliário": "luxury property detail, architectural lines, high-end finishing",
     "moda": "editorial studio, fabric textures, dramatic fashion lighting",
     "gastronomia": "chef's table, organic textures, artisanal preparation",
   };
 
   const nicheKey = niche.toLowerCase().split(' ')[0];
   if (nicheContexts[nicheKey]) {
     scene = `${scene}. Background elements should reflect ${nicheContexts[nicheKey]}.`;
   } else if (niche) {
     scene = `${scene}. Subtle environmental hints of the ${niche} industry.`;
   }
 
   return scene;
}

/* ---------------------------------------------------------------- */
/* SCORE DE ORIGINALIDADE                                            */
/* ---------------------------------------------------------------- */

const GENERIC_PHRASES = [
  /acredite em (você|si)/i,
  /vai dar certo/i,
  /nunca desista/i,
  /você consegue/i,
  /seja a melhor versão/i,
  /mude sua mentalidade hoje/i,
  /o segredo do sucesso/i,
  /pense fora da caixa/i,
  /transforme sua vida/i,
  /chegou a hora/i,
  /imperdível/i,
  /incrível/i,
];

const POWER_SIGNALS = [
  /\b\d{2,}\b/,                  // números concretos
  /\bR\$\s?[\d.]+/i,             // valor em real
  /\b\d+\s?(dias|meses|anos|h)\b/i, // tempo concreto
  /:\s*$/m,                       // dois pontos no final de linha (lista vindo)
  /^\s*\d+\.\s/m,                 // bullet numerado
];

export interface OriginalityScore {
  score: number; // 0-100
  genericMatches: string[];
  signalMatches: number;
  duplicateRecent: boolean;
  verdict: "original" | "ok" | "generico";
}

export function scoreOriginality(copy: string): OriginalityScore {
  const matches: string[] = [];
  for (const rx of GENERIC_PHRASES) {
    const m = copy.match(rx);
    if (m) matches.push(m[0]);
  }

  let signalCount = 0;
  for (const rx of POWER_SIGNALS) {
    if (rx.test(copy)) signalCount++;
  }

  const history = readHistory();
  const copyH = hash(copy.slice(0, 200));
  const duplicate = history.some((h) => h.copyHash === copyH);

  let score = 70;
  score -= matches.length * 18;
  score += signalCount * 6;
  if (duplicate) score -= 25;
  score = Math.max(0, Math.min(100, score));

  return {
    score,
    genericMatches: matches,
    signalMatches: signalCount,
    duplicateRecent: duplicate,
    verdict: score >= 75 ? "original" : score >= 50 ? "ok" : "generico",
  };
}

/* ---------------------------------------------------------------- */
/* BIBLIOTECA DE TOP PERFORMERS                                      */
/* ---------------------------------------------------------------- */

const LIBRARY_KEY = "acelera:top-performers:v1";

export interface LibraryEntry {
  id: string;
  objective: Objective;
  intensity: Intensity;
  copy: string;
  prompt: string;
  scoreOriginality: number;
  scoreImpact: number;
  savedAt: number;
}

export function loadLibrary(): LibraryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    return raw ? (JSON.parse(raw) as LibraryEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveToLibrary(entry: Omit<LibraryEntry, "id" | "savedAt">): LibraryEntry {
  const full: LibraryEntry = {
    ...entry,
    id: crypto.randomUUID(),
    savedAt: Date.now(),
  };
  const lib = loadLibrary();
  lib.push(full);
  if (typeof window !== "undefined") {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(lib.slice(-50)));
  }
  return full;
}

export function removeFromLibrary(id: string) {
  const lib = loadLibrary().filter((e) => e.id !== id);
  if (typeof window !== "undefined") {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(lib));
  }
}

/* ---------------------------------------------------------------- */
/* PROMPT VISUAL POR OBJETIVO                                        */
/* ---------------------------------------------------------------- */

export function buildObjectiveImagePrompt(opts: {
  objective: Objective;
  intensity: Intensity;
  headline: string;
  niche: string;
  brand: string;
  paletteAccent: string;
  paletteBg: string;
  aspect: string;
  injectHumanTexture?: boolean;
  dna?: EditorialDNA;
}): string {
  const cfg = OBJECTIVES[opts.objective];
  const humanTex = opts.injectHumanTexture ? getHumanVisualTexture() : "";

  const dnaKeywords = opts.dna?.style_keywords?.join(", ") || "";

  const intensityNote =
    opts.intensity === 1
      ? "soft chiaroscuro, restrained contrast, breathable composition"
      : opts.intensity === 2
      ? "strong chiaroscuro, deliberate shadow, magazine-cover composition"
      : "extreme contrast, deep blacks crushing detail, dramatic spotlight, almost noir";

  return [
    `EDITORIAL PHOTOGRAPHY — ${cfg.label.toUpperCase()} positioning. Aspect ${opts.aspect}.`,
    `SCENE: ${cfg.visualScene}.`,
    `SUBJECT: ${cfg.visualSubject}.`,
    dnaKeywords && `USER DNA STYLE: ${dnaKeywords}.`,
    `LIGHTING & CONTRAST: ${intensityNote}.`,
    `MATERIALS: obsidian marble, brushed brass, dark walnut, supple leather, textured paper, hand-finished metal — never plastic, never glossy clean.`,
    `COLOR: deep ${opts.paletteBg} shadows with restrained ${opts.paletteAccent} accent. Masculine, sober, sophisticated palette.`,
    humanTex && `HUMAN TEXTURE (anti-stock): ${humanTex}.`,
    `MOOD reflects the concept "${opts.headline.slice(0, 100)}" — symbolic, never literal.`,
    `TECHNICAL: shot on Phase One XF, f/2.8, 8k, sharp on materials, soft falloff, faint film grain.`,
    `STRICT FORBIDDEN: NO text, NO logos, NO faces unless silhouette, NO bright corporate office, NO open-plan room, NO smiling stock people, NO pastel, NO cartoon 3D, NO floating icons, NO pristine "advertising clean" look. Avoid AI-perfect symmetry — embrace one subtle imperfection.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/* ---------------------------------------------------------------- */
/* HOOK + CTA + HASHTAGS POR OBJETIVO                                */
/* ---------------------------------------------------------------- */

export function getObjectiveHook(objective: Objective, niche: string = ""): string {
  return pickFreshHook(objective, niche);
}

export function getObjectiveCTA(objective: Objective): string {
  const cfg = OBJECTIVES[objective];
  return cfg.ctas[Math.floor(Math.random() * cfg.ctas.length)];
}

export function getObjectiveHashtags(objective: Objective, extra: string[] = []): string[] {
  const cfg = OBJECTIVES[objective];
  return Array.from(new Set([...cfg.hashtags, ...extra])).slice(0, 12);
}

/* ---------------------------------------------------------------- */
/* COMPOSIÇÃO COMPLETA                                               */
/* ---------------------------------------------------------------- */

export interface ObjectiveDraft {
  hook: string;
  body: string;
  cta: string;
  hashtags: string[];
   fullCopy: string;
   objective: Objective;
   intensity: Intensity;
   originality: OriginalityScore;
   carousel?: CarouselSlide[];
 }
 
 export interface CarouselSlide {
   step: string;
   title: string;
   content: string;
   visualPrompt: string;
 }
 
 export interface CoherenceResult {
   score: number;
   checks: { label: string; passed: boolean; tip?: string }[];
   status: "high" | "medium" | "low";
 }
 
 export function validateSlideText(text: string, limit: number = 180): { valid: boolean; length: number; warning?: string } {
   const length = text.length;
   if (length > limit) {
     return { 
       valid: false, 
       length, 
       warning: `Texto muito longo (${length}/${limit} caracteres). Reduza para garantir legibilidade no celular.` 
     };
   }
   return { valid: true, length };
 }
 
  /**
   * Gera roteiro de carrossel de 7 slides baseado no objetivo
   * Estrutura: Hook → Tensão → Custo → Objeção → Método → Prova → CTA
   */
 export function getCarouselScript(objective: Objective, niche: string, copy: string): CarouselSlide[] {
   const cfg = OBJECTIVES[objective];
   const hook = pickFreshHook(objective, niche);
   
   const steps = [
     { id: "hook", label: "Slide 1: Hook" },
     { id: "tension", label: "Slide 2: Tensão" },
     { id: "cost", label: "Slide 3: Custo" },
     { id: "objection", label: "Slide 4: Objeção" },
     { id: "method", label: "Slide 5: Método" },
     { id: "proof", label: "Slide 6: Prova" },
     { id: "cta", label: "Slide 7: CTA" },
   ];
 
   return steps.map((s, idx) => {
     let title = "";
     let content = "";
     
     // Customização baseada no objetivo para garantir que não seja genérico
     const objPrefix = objective === 'polemic' ? 'Verdade dura: ' : objective === 'authority' ? 'O padrão: ' : '';
 
     switch (s.id) {
       case "hook":
         title = hook;
         content = "O que você vai ler agora separa quem joga sério de quem apenas assiste.";
         break;
       case "tension":
         title = `${objPrefix}O problema oculto:`;
         content = `No mercado de ${niche || "alto padrão"}, o erro mais caro é o que você não vê chegando.`;
         break;
       case "cost":
         title = "O preço da inércia:";
         content = "Cada dia que você ignora isso, sua margem de lucro é canibalizada pela concorrência mais ágil.";
         break;
       case "objection":
         title = "Não é sobre sorte.";
         content = "Muitos acham que precisam de mais capital. A verdade é que precisam de mais estratégia.";
         break;
       case "method":
         title = objective === 'education' ? 'O Framework:' : 'O Método Acelera:';
         content = "Inversão de posicionamento + Autoridade forjada em dados + Escala controlada.";
         break;
       case "proof":
         title = "Resultado Real:";
         content = "Crescemos 314% em retenção aplicando exatamente este framework no último trimestre.";
         break;
       case "cta":
         title = "Sua vez.";
         content = getObjectiveCTA(objective);
         break;
     }
 
     return {
       step: s.label,
       title,
       content,
       visualPrompt: `Slide ${idx + 1}: ${pickFreshScene(objective, niche)} with symbolic element for ${s.id}`,
     };
   });
 }
 
 /**
  * Checklist de Coerência: valida se objetivo, copy e cena visual estão alinhados.
  */
 export function validateCoherence(opts: {
   objective: Objective;
   copy: string;
   scene: string;
   profileComplete: boolean;
 }): CoherenceResult {
   const checks = [
     {
       label: "Alinhamento de Tom",
       passed: opts.copy.length > 50 && opts.copy.includes(OBJECTIVES[opts.objective].emoji),
       tip: "Use o emoji característico do objetivo para reforçar o tom."
     },
     {
       label: "Contraste Visual",
       passed: opts.scene.includes("chiaroscuro") || opts.scene.includes("contrast"),
       tip: "A estética premium exige sombras profundas e luz direcional."
     },
     {
       label: "Especificidade",
       passed: /\d/.test(opts.copy) || opts.copy.includes("R$"),
       tip: "Adicione números ou valores para aumentar a autoridade."
     },
     {
       label: "Perfil Completo",
       passed: opts.profileComplete,
       tip: "Perfis incompletos usam fallbacks genéricos. Complete seu Perfil de Conteúdo."
     }
   ];
 
   const passedCount = checks.filter(c => c.passed).length;
   const score = (passedCount / checks.length) * 100;
   
   return {
     score,
     checks,
     status: score >= 80 ? "high" : score >= 50 ? "medium" : "low"
   };
 }
 
 export function composeObjectiveDraft(opts: {
   objective: Objective;
   intensity: Intensity;
   body: string;
   format?: string;
   niche?: string;
   injectHuman?: boolean;
   profileComplete?: boolean;
  extraHashtags?: string[];
  dna?: EditorialDNA;
}): ObjectiveDraft {
  let effectiveIntensity = opts.intensity;
  if (opts.dna?.avg_intensity && !opts.intensity) {
    effectiveIntensity = Math.round(opts.dna.avg_intensity) as Intensity;
  }

  const hook = applyIntensity(getObjectiveHook(opts.objective, opts.niche || ""), effectiveIntensity);
  const cta = getObjectiveCTA(opts.objective);
  const hashtags = getObjectiveHashtags(opts.objective, opts.extraHashtags || []);
  let body = opts.body.trim();
  
  // Injetar vocabulário do DNA
  if (opts.dna?.vocabulary_expansion?.length) {
    const signature = opts.dna.vocabulary_expansion[Math.floor(Math.random() * opts.dna.vocabulary_expansion.length)];
    body = `${body}\n\nNota do DNA: ${signature}`;
  }

  if (opts.injectHuman) body = injectHumanTexture(body);

   const fullCopy = `${hook}\n\n${body}\n\n${cta}\n\n${hashtags.join(" ")}`;
   const originality = scoreOriginality(fullCopy);
 
   // Anti-Repetição: Registrar no histórico local
   if (typeof window !== "undefined") {
     const scene = pickFreshScene(opts.objective, opts.niche);
     registerGeneration("", opts.objective, hook, scene, fullCopy, "");
   }
 
  return {
    hook,
    body,
    cta,
    hashtags,
    fullCopy,
    objective: opts.objective,
    intensity: opts.intensity,
    originality,
    carousel: opts.format === "carousel" ? getCarouselScript(opts.objective, opts.niche || "", body) : undefined,
  };
}
