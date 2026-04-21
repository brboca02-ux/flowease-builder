// OpenAI-compatible handler via Lovable AI Gateway.
// Uses LOVABLE_API_KEY (already configured). Default model: google/gemini-2.5-flash (free tier).
import { ExecutionError } from "../errorCodes";

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const DEFAULT_MODEL = "google/gemini-2.5-flash";
const TIMEOUT_MS = 30_000;

export interface OpenAIConfig {
  model?: string;
  prompt?: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface OpenAIOutput {
  text: string;
  model: string;
  tokensIn?: number;
  tokensOut?: number;
  finishReason?: string;
}

function interpolate(template: string, ctx: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path: string) => {
    const parts = path.split(".");
    let cur: unknown = ctx;
    for (const p of parts) {
      if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) {
        cur = (cur as Record<string, unknown>)[p];
      } else {
        return "";
      }
    }
    return typeof cur === "string" ? cur : JSON.stringify(cur ?? "");
  });
}

export async function executeOpenAI(
  config: OpenAIConfig,
  upstream: Record<string, unknown>,
): Promise<OpenAIOutput> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) {
    throw new ExecutionError(
      "MISSING_CREDENTIAL",
      "LOVABLE_API_KEY não configurada no servidor.",
    );
  }
  const promptTemplate = (config.prompt ?? "").trim();
  if (!promptTemplate) {
    throw new ExecutionError("MISSING_CONFIG", "Prompt do OpenAI não informado.");
  }

  const model = config.model || DEFAULT_MODEL;
  const userContent = interpolate(promptTemplate, upstream);
  const messages: { role: string; content: string }[] = [];
  if (config.systemPrompt) messages.push({ role: "system", content: config.systemPrompt });
  messages.push({ role: "user", content: userContent });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(GATEWAY_URL, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: config.temperature ?? 0.7,
        max_tokens: config.maxTokens,
      }),
    });
  } catch (err) {
    clearTimeout(timer);
    if ((err as Error).name === "AbortError") {
      throw new ExecutionError("TIMEOUT", "OpenAI demorou demais para responder.");
    }
    throw new ExecutionError("NETWORK_ERROR", `Falha de rede: ${(err as Error).message}`, err);
  }
  clearTimeout(timer);

  if (res.status === 429) {
    throw new ExecutionError("OPENAI_429", "Limite de requisições atingido (429).");
  }
  if (res.status === 402) {
    throw new ExecutionError("OPENAI_402", "Créditos esgotados. Adicione saldo no workspace.");
  }
  if (!res.ok) {
    const body = await res.text();
    throw new ExecutionError(
      "UPSTREAM_ERROR",
      `OpenAI gateway retornou ${res.status}: ${body.slice(0, 300)}`,
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    model?: string;
  };
  const text = data.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) {
    throw new ExecutionError("UPSTREAM_ERROR", "Resposta vazia do modelo.");
  }
  return {
    text,
    model: data.model ?? model,
    tokensIn: data.usage?.prompt_tokens,
    tokensOut: data.usage?.completion_tokens,
    finishReason: data.choices?.[0]?.finish_reason,
  };
}
