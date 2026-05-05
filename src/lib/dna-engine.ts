 import { supabase } from "@/integrations/supabase/client";
 import { Objective, Intensity, LibraryEntry } from "./objective-engine";
 
 import { EditorialDNA, DEFAULT_DNA, Objective, Intensity, LibraryEntry } from "./objective-engine";
 
 export interface DNALogEntry {
   id: string;
   created_at: string;
   previous_dna: EditorialDNA | null;
   current_dna: EditorialDNA;
   changes: {
     reinforced: string[];
     penalized: string[];
     delta: string;
   };
 }
   /** Busca o histórico de evolução do DNA */
   async getEvolutionLogs(userId: string): Promise<DNALogEntry[]> {
     const { data, error } = await supabase
       .from("dna_evolution_logs")
       .select("*")
       .eq("user_id", userId)
       .order("created_at", { ascending: false })
       .limit(10);
 
     if (error) return [];
     return data as unknown as DNALogEntry[];
   },
 
   /** Salva um log de evolução */
   async logEvolution(userId: string, previous: EditorialDNA | null, current: EditorialDNA, changes: DNALogEntry["changes"]) {
     const { error } = await supabase
       .from("dna_evolution_logs")
       .insert({
         user_id: userId,
         previous_dna: previous as any,
         current_dna: current as any,
         changes: changes as any
       });
 
     if (error) console.error("Erro ao logar evolução do DNA:", error);
   },
 
 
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
 
     const previousDNA = await this.getDNA(userId);
     const reinforced: string[] = [];
     const penalized: string[] = [];
 
     if (dominantObjective !== previousDNA.dominant_objective) {
       reinforced.push(`Novo objetivo dominante: ${dominantObjective}`);
     }
 
     styleKeywords.forEach(kw => {
       if (!previousDNA.style_keywords.includes(kw)) {
         reinforced.push(`Padrão estético detectado: ${kw}`);
       }
     });
 
     const updatedDNA: EditorialDNA = {
       ...previousDNA,
       dominant_objective: dominantObjective,
       avg_intensity: Number(avgIntensity.toFixed(1)),
       style_keywords: Array.from(new Set([...previousDNA.style_keywords, ...styleKeywords])),
       evolution_score: evolutionScore,
       last_learned_at: new Date().toISOString(),
     };
 
     await this.saveDNA(userId, updatedDNA);
     
     await this.logEvolution(userId, previousDNA, updatedDNA, {
       reinforced,
       penalized,
       delta: `Evolução para ${evolutionScore}% de maturidade editorial.`
     });
 
     return updatedDNA;
   },
 };