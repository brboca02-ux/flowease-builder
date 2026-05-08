 import { supabase } from "@/integrations/supabase/client";
 
 export interface AIChatMessage {
   role: "system" | "user" | "assistant";
   content: string;
 }
 
 export interface AIChatOptions {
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
    * Specialized image generation via Lovable AI (Nano Banana)
    */
   async generateImage(prompt: string, options: AIChatOptions = {}) {
     return this.chat(
       [{ role: "user", content: prompt }],
       {
         ...options,
         model: options.model || "google/gemini-2.5-flash-image",
         modalities: ["image", "text"]
       }
     );
   }
 };