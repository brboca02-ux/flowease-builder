 import { supabase } from "@/integrations/supabase/client";
 
 export interface AIChatMessage {
   role: "system" | "user" | "assistant";
   content: string;
 }
 
 export interface AIChatOptions extends Record<string, any> {
 export interface GenerateImageResult {
   ok: boolean;
   imageUrl?: string;
   error?: string;
   errorCode?: "NO_CREDITS" | "RATE_LIMIT" | "INVALID_PROMPT" | "PROVIDER_ERROR" | "UNKNOWN";
   provider: "lovable";
 }
 
   model?: string;
   temperature?: number;
   max_tokens?: number;
   response_format?: { type: "json_object" | "text" };
   modalities?: string[];
 }
 
 /**
  * Lovable AI Gateway Client
  * Centralizes all AI calls using the Lovable internal infrastructure.
  */
 export const aiGateway = {
   /**
    * Standard chat completion via Lovable AI Gateway
    */
   async chat(messages: AIChatMessage[], options: AIChatOptions = {}) {
     const { data: { session } } = await supabase.auth.getSession();
     
     // Using Lovable AI Gateway endpoint
     // This works natively in Lovable Cloud environments using the LOVABLE_API_KEY
     // For client-side calls, we route through an Edge Function to protect the key
     const { data, error } = await supabase.functions.invoke("lovable-ai-proxy", {
       body: {
         messages,
         ...options,
         model: options.model || "google/gemini-2.5-flash"
       }
     });
 
     if (error) {
       console.error("[ai-gateway-error]", error);
       throw new Error(error.message || "Falha na comunicação com a IA.");
     }
 
     return data;
   },
 
   /**
    * Centralized image generation via Lovable AI Gateway.
    * Normalizes response for consistent UI consumption.
    */
   async generateImage(prompt: string, options: AIChatOptions = {}): Promise<GenerateImageResult> {
     try {
       const data = await this.chat(
         [{ role: "user", content: prompt }],
         {
           ...options,
           model: options.model || "google/gemini-2.5-flash-image",
           modalities: ["image", "text"]
         }
       );
 
       const imageUrl = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
       
       if (!imageUrl) {
         return { ok: false, error: "A IA não retornou uma imagem.", errorCode: "PROVIDER_ERROR", provider: "lovable" };
       }
 
       return { ok: true, imageUrl, provider: "lovable" };
     } catch (err: any) {
       console.error("[generate-image-fail]", err);
       
       let errorCode: GenerateImageResult["errorCode"] = "UNKNOWN";
       let errorMessage = "Não foi possível gerar a imagem agora.";
 
       if (err.message?.includes("402") || err.message?.includes("credits") || err.message?.includes("Créditos")) {
         errorCode = "NO_CREDITS";
         errorMessage = "Créditos da IA esgotados. Adicione créditos no workspace da Lovable para continuar.";
       } else if (err.message?.includes("429") || err.message?.includes("rate limit") || err.message?.includes("Muitas tentativas")) {
         errorCode = "RATE_LIMIT";
         errorMessage = "Muitas tentativas em sequência. Aguarde alguns segundos e tente novamente.";
       } else if (err.message?.includes("timeout") || err.message?.includes("demorou")) {
         errorCode = "PROVIDER_ERROR";
         errorMessage = "A geração demorou mais que o esperado. Tente novamente.";
       }
 
       return { ok: false, error: errorMessage, errorCode, provider: "lovable" };
     }
   }
 };