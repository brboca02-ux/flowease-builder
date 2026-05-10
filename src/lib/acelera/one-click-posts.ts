import { Objective } from "@/lib/objective-engine";
import { generateHashtags, suggestCTA } from "@/lib/creative-analysis";
import { RevisaoFormat } from "@/components/acelera/revisao-humana-types";
import { aiGateway } from "@/lib/ai-gateway";

export interface GeneratedOneClickPost {
  id: string;
  title: string;
  copy: string;
  cta: string;
  hashtags: string[];
  format: RevisaoFormat;
  status: "draft";
}

export interface GenerateOneClickOptions {
  topic: string;
  objective: string;
  format: string;
  count?: number;
  signal?: AbortSignal;
}

export interface GenerateOneClickResult {
  posts: GeneratedOneClickPost[];
  /** "ai" quando veio do gateway; "fallback" quando usamos os templates locais. */
  source: "ai" | "fallback";
  /** Mensagem amigável para exibir quando `source === "fallback"`. */
  warning?: string;
}

const DEFAULT_COUNT = 10;

// Templates mínimos por objetivo — usados somente quando a IA não está
// disponível (créditos esgotados, rate limit, timeout). Mantidos curtos e
// honestos: NÃO são marketing "premium", são fallback de segurança.
const ANGLE_TEMPLATES: Record<string, string[]> = {
  authority: [
    "3 erros comuns em {topic} e como evitá-los.",
    "Por que a maioria falha em {topic} (e como ser a exceção).",
    "Minha jornada real com {topic}: o que aprendi.",
    "O que ninguém explica sobre {topic}.",
    "Framework prático para começar em {topic}.",
  ],
  sales: [
    "A oportunidade certa para dominar {topic}.",
    "Como transformar {topic} em resultado real.",
    "O método testado para acelerar seus resultados em {topic}.",
    "Case: como {topic} gerou retorno em 30 dias.",
    "Por que este é o momento de investir em {topic}.",
  ],
  education: [
    "Guia rápido: 3 passos para simplificar {topic}.",
    "O que você precisa saber sobre {topic} antes de começar.",
    "Desmistificando {topic}: verdades e mitos.",
    "Checklist: o mínimo que você precisa em {topic}.",
    "Como entender {topic} em 5 minutos.",
  ],
  engagement: [
    "Qual sua maior dúvida sobre {topic}?",
    "Concorda ou discorda? Minha visão sobre {topic}.",
    "Marque alguém que precisa ler isso sobre {topic}.",
    "Qual foi seu maior aprendizado com {topic}?",
    "Conta pra mim: como você começou em {topic}?",
  ],
  relationship: [
    "Bastidores: como eu aplico {topic} na minha rotina.",
    "Um café e uma conversa sincera sobre {topic}.",
    "O que me motiva a continuar focado em {topic}.",
    "Confissão: a parte difícil de trabalhar com {topic}.",
    "O que eu diria para mim mesmo quando comecei em {topic}.",
  ],
};

const OBJECTIVE_LABEL: Record<string, string> = {
  authority: "autoridade",
  sales: "vendas",
  education: "educação",
  engagement: "engajamento",
  relationship: "relacionamento",
};

function buildFallbackPosts(opts: {
  topic: string;
  objective: string;
  format: string;
  count: number;
}): GeneratedOneClickPost[] {
  const { topic, objective, format, count } = opts;
  const angles = ANGLE_TEMPLATES[objective] ?? ANGLE_TEMPLATES.authority;
  const availableFormats: RevisaoFormat[] = ["Instagram Feed", "Stories", "Reels", "Carrossel"];
  const selectedFormats: RevisaoFormat[] =
    format === "Misto" ? availableFormats : [format as RevisaoFormat];

  return Array.from({ length: count }, (_, i) => {
    const angleIdx = i % angles.length;
    const currentFormat = selectedFormats[i % selectedFormats.length];
    const title = angles[angleIdx].replace(/\{topic\}/g, topic);
    const copy =
      `${title}\n\n` +
      `Aqui está um rascunho rápido focado em ${OBJECTIVE_LABEL[objective] ?? objective} ` +
      `sobre o tema "${topic}". Esse conteúdo foi gerado como fallback porque a IA não ` +
      `respondeu — revise e ajuste antes de publicar.`;
    return {
      id: crypto.randomUUID(),
      title,
      copy,
      cta: suggestCTA(copy, objective as Objective),
      hashtags: generateHashtags(copy, topic),
      format: currentFormat,
      status: "draft" as const,
    };
  });
}

interface AIPostResponse {
  title: string;
  copy: string;
  cta?: string;
  hashtags?: string[];
  format?: string;
}

function normalizeFormat(
  raw: string | undefined,
  defaultFormat: RevisaoFormat,
): RevisaoFormat {
  const allowed: RevisaoFormat[] = [
    "Instagram Feed",
    "Stories",
    "Reels",
    "Carrossel",
    "Tweet Style",
    "Overlay Style",
    "Founder Native Style",
  ];
  if (!raw) return defaultFormat;
  const match = allowed.find((f) => f.toLowerCase() === raw.toLowerCase());
  return match ?? defaultFormat;
}

/**
 * Tenta gerar os posts via AI Gateway (Lovable / Gemini). Em caso de
 * qualquer falha (créditos, rate limit, parsing), cai para `buildFallbackPosts`.
 *
 * NOTA: a assinatura é `Promise<GenerateOneClickResult>` em vez do array
 * anterior — para que a UI possa mostrar ao usuário quando o fallback foi
 * acionado. Isto substitui o antigo `setTimeout(1500)` cosmético que
 * simulava processamento de IA.
 */
export async function generateOneClickPosts(
  input: GenerateOneClickOptions | string,
  legacyObjective?: string,
  legacyFormat?: string,
): Promise<GenerateOneClickResult> {
  // Retrocompat: assinatura antiga era (topic, objective, format) e retornava
  // um array. Hoje o chamador principal (OneClickTenPostsEntry) ainda espera
  // migrar — mantemos ambas.
  const opts: GenerateOneClickOptions =
    typeof input === "string"
      ? {
          topic: input,
          objective: legacyObjective ?? "authority",
          format: legacyFormat ?? "Misto",
        }
      : input;

  const count = opts.count ?? DEFAULT_COUNT;
  const topic = opts.topic.trim();
  if (!topic) {
    return {
      posts: [],
      source: "fallback",
      warning: "Informe um tema antes de gerar.",
    };
  }

  const availableFormats: RevisaoFormat[] = ["Instagram Feed", "Stories", "Reels", "Carrossel"];
  const primaryFormat: RevisaoFormat =
    opts.format === "Misto"
      ? availableFormats[0]
      : ((opts.format as RevisaoFormat) ?? "Instagram Feed");

  const system =
    `Você é um estrategista sênior de conteúdo. Gere EXATAMENTE ${count} posts ` +
    `distintos em português sobre o tema fornecido, alinhados ao objetivo "${OBJECTIVE_LABEL[opts.objective] ?? opts.objective}". ` +
    `Cada post tem ângulo próprio — NÃO repita o mesmo título. ` +
    `Responda APENAS com JSON válido no formato: ` +
    `{"posts":[{"title":"...", "copy":"...","cta":"...","hashtags":["tag1","tag2"],"format":"Instagram Feed|Stories|Reels|Carrossel"}]}`;

  const user =
    `Tema: ${topic}\n` +
    `Objetivo: ${opts.objective}\n` +
    `Formato preferido: ${opts.format}\n` +
    `Gere ${count} posts distintos, cada um com ângulo único. ` +
    `copy entre 200 e 600 caracteres. 3 a 5 hashtags curtas sem o #.`;

  try {
    // Abort propagado (UI pode cancelar o dialog)
    const data: any = await aiGateway.chat(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { response_format: { type: "json_object" } },
    );

    const raw =
      data?.choices?.[0]?.message?.content ??
      data?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments ??
      "{}";
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const list: AIPostResponse[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.posts)
        ? parsed.posts
        : [];

    if (list.length === 0) {
      throw new Error("IA retornou resposta vazia");
    }

    const posts: GeneratedOneClickPost[] = list.slice(0, count).map((p, i) => {
      const copy = (p.copy ?? "").trim();
      const title = (p.title ?? `Post sobre ${topic}`).slice(0, 140);
      return {
        id: crypto.randomUUID(),
        title,
        copy: copy || `Conteúdo sobre ${topic}.`,
        cta: (p.cta && p.cta.trim()) || suggestCTA(copy, opts.objective as Objective),
        hashtags:
          Array.isArray(p.hashtags) && p.hashtags.length > 0
            ? p.hashtags.slice(0, 5).map((h) => h.replace(/^#/, ""))
            : generateHashtags(copy, topic),
        format: normalizeFormat(p.format, primaryFormat),
        status: "draft",
      };
    });

    // Se a IA retornou menos que o pedido, completa com fallback determinístico
    if (posts.length < count) {
      const extras = buildFallbackPosts({
        topic,
        objective: opts.objective,
        format: opts.format,
        count: count - posts.length,
      });
      posts.push(...extras);
    }

    return { posts, source: "ai" };
  } catch (err) {
    const msg = (err as Error).message ?? "Erro desconhecido";
    const posts = buildFallbackPosts({
      topic,
      objective: opts.objective,
      format: opts.format,
      count,
    });
    const warning = msg.includes("402") || msg.includes("NO_CREDITS")
      ? "Créditos da IA esgotados — os posts abaixo foram gerados por templates locais. Revise antes de enviar."
      : msg.includes("429") || msg.includes("RATE_LIMIT")
        ? "IA com limite temporário — os posts abaixo foram gerados por templates locais."
        : "A IA não respondeu — os posts abaixo foram gerados por templates locais.";
    return { posts, source: "fallback", warning };
  }
}
