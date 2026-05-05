 import { supabase } from "@/integrations/supabase/client";
 import { Objective, Intensity, LibraryEntry } from "./objective-engine";
 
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
 
 /**
  * DNA Engine — Camada de persistência e evolução do estilo editorial.
  */
 export const dnaEngine = {
   /** Busca o DNA Editorial do banco de dados */
   async getDNA(userId: string): Promise<EditorialDNA> {
     const { data, error } = await supabase
       .from("user_content_profile")
       .select("editorial_dna")
       .eq("user_id", userId)
       .single();
 
     if (error || !data?.editorial_dna) return DEFAULT_DNA;
     return data.editorial_dna as unknown as EditorialDNA;
   },
 
   /** Salva o DNA Editorial no banco de dados */
   async saveDNA(userId: string, dna: EditorialDNA) {
     const { error } = await supabase
       .from("user_content_profile")
       .update({ editorial_dna: dna as any })
       .eq("user_id", userId);
 
     if (error) throw error;
   },
 
   /** 
    * "Aprende" com a biblioteca de Top Performers.
    * Analisa padrões de objetivos, intensidades e palavras-chave.
    */
   async learnFromPerformance(userId: string, library: LibraryEntry[]): Promise<EditorialDNA> {
     if (library.length === 0) return DEFAULT_DNA;
 
     // 1. Calcular objetivo dominante
     const objectiveCounts: Record<string, number> = {};
     library.forEach((entry) => {
       objectiveCounts[entry.objective] = (objectiveCounts[entry.objective] || 0) + 1;
     });
     const dominantObjective = Object.entries(objectiveCounts).reduce((a, b) => (a[1] > b[1] ? a : b))[0] as Objective;
 
     // 2. Média de intensidade
     const avgIntensity = library.reduce((acc, entry) => acc + entry.intensity, 0) / library.length;
 
     // 3. Extrair palavras recorrentes (simulado)
     const styleKeywords = ["editorial", "premium", dominantObjective];
     if (avgIntensity > 2.5) styleKeywords.push("agressivo", "confrontador");
 
     // 4. Evolução
     const evolutionScore = Math.min(100, library.length * 10); // Evolui conforme gera conteúdo validado
 
     const currentDNA = await this.getDNA(userId);
     const updatedDNA: EditorialDNA = {
       ...currentDNA,
       dominant_objective: dominantObjective,
       avg_intensity: Number(avgIntensity.toFixed(1)),
       style_keywords: Array.from(new Set([...currentDNA.style_keywords, ...styleKeywords])),
       evolution_score: evolutionScore,
       last_learned_at: new Date().toISOString(),
     };
 
     await this.saveDNA(userId, updatedDNA);
     return updatedDNA;
   },
 };