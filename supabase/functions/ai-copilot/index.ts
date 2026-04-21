// AI Co-Pilot — gera workflow a partir de descrição em linguagem natural
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `Você é um engenheiro de automação no-code. Converte descrições em workflows visuais.

NÓS DISPONÍVEIS (use exatamente estes tipos):
- "rss" (trigger): Monitora feed RSS
- "schedule" (trigger): Agendamento por horário
- "webhook" (trigger): Recebe POST HTTP
- "pinterest" (trigger): Monitora pins
- "openai" (action): Gera/transforma texto com IA
- "googleSheets" (action): Adiciona linha em planilha
- "buffer" (action): Posta no Buffer (genérico)
- "wordpress" (action): Cria post WordPress
- "socialPublisher" (action): Posta no Instagram via Buffer

REGRAS:
1. Comece SEMPRE com 1 trigger (rss, schedule, webhook ou pinterest)
2. Conecte em sequência linear (cada nó tem 1 entrada e 1 saída)
3. Posicione horizontalmente: x começa em 60, incrementa 320 por nó. y = 140
4. IDs sequenciais: "n1", "n2", "n3"...
5. Edges: { id: "e1-2", source: "n1", target: "n2" }
6. Títulos curtos e em português
7. Subtitle: 1 linha contextual (ex: "Tech news", "Resumir em 2 parágrafos")
8. Mínimo 2 nós, máximo 6.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { prompt } = await req.json();
    if (!prompt || typeof prompt !== "string" || prompt.length < 5) {
      return new Response(
        JSON.stringify({ error: "Descrição muito curta" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY não configurada");
    }

    const response = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: prompt },
          ],
          tools: [
            {
              type: "function",
              function: {
                name: "generate_workflow",
                description: "Retorna nodes e edges do workflow.",
                parameters: {
                  type: "object",
                  properties: {
                    workflowName: {
                      type: "string",
                      description: "Nome curto e descritivo do workflow em português",
                    },
                    nodes: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          type: {
                            type: "string",
                            enum: [
                              "rss",
                              "schedule",
                              "webhook",
                              "pinterest",
                              "openai",
                              "googleSheets",
                              "buffer",
                              "wordpress",
                              "socialPublisher",
                            ],
                          },
                          title: { type: "string" },
                          subtitle: { type: "string" },
                          x: { type: "number" },
                          y: { type: "number" },
                        },
                        required: ["id", "type", "title", "subtitle", "x", "y"],
                        additionalProperties: false,
                      },
                    },
                    edges: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          source: { type: "string" },
                          target: { type: "string" },
                        },
                        required: ["id", "source", "target"],
                        additionalProperties: false,
                      },
                    },
                  },
                  required: ["workflowName", "nodes", "edges"],
                  additionalProperties: false,
                },
              },
            },
          ],
          tool_choice: {
            type: "function",
            function: { name: "generate_workflow" },
          },
        }),
      },
    );

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Muitas requisições. Aguarde alguns segundos." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Créditos de IA esgotados. Adicione créditos no workspace." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      throw new Error(`AI gateway: ${response.status}`);
    }

    const data = await response.json();
    const toolCall = data?.choices?.[0]?.message?.tool_calls?.[0];
    if (!toolCall?.function?.arguments) {
      throw new Error("IA não retornou estrutura válida");
    }

    const parsed = JSON.parse(toolCall.function.arguments);

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("ai-copilot error:", e);
    return new Response(
      JSON.stringify({
        error: e instanceof Error ? e.message : "Erro desconhecido",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
