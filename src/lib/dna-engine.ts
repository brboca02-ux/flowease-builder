 import { supabase } from "@/integrations/supabase/client";
 import { EditorialDNA, DEFAULT_DNA, Objective, Intensity, LibraryEntry, OBJECTIVES, checkSemanticSimilarity } from "./objective-engine";
 import type { TrendItem, ViralNewsItem } from "./agenda-api";

const DNA_FILE_FORMAT = "acelera-dna";
const DNA_FILE_VERSION = 1;

export interface DNAFile {
  format: typeof DNA_FILE_FORMAT;
  version: number;
  exported_at?: string;
  _instructions?: Record<string, string>;
  dna: EditorialDNA;
}
 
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
 
 /**
  * DNA Engine — Camada de persistência e evolução do estilo editorial.
  */
 export const dnaEngine = {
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
    * Injeta contexto de tendência no DNA.
    * Analisa temas emergentes e adiciona ao DNA sem substituir a identidade fixa.
    */
   async syncTrends(userId: string, trends: TrendItem[], news: ViralNewsItem[]): Promise<EditorialDNA> {
     const currentDNA = await this.getDNA(userId);
     const themes = new Set<string>(currentDNA.style_keywords);
     const patterns = new Set<string>(currentDNA.top_hooks_patterns);
     const reinforced: string[] = [];
 
     // Analisa top 3 tendências
     trends.slice(0, 3).forEach(t => {
       t.keywords.slice(0, 2).forEach(kw => {
         if (!themes.has(kw)) {
           themes.add(kw);
           reinforced.push(`Tema emergente: ${kw}`);
         }
       });
     });
 
     // Analisa virais explosivos
     news.filter(n => n.viralLevel === 'explosivo').slice(0, 2).forEach(n => {
       n.hookSuggestions.slice(0, 1).forEach(hook => {
         const pattern = hook.split(' ').slice(0, 3).join(' ') + '...';
         if (!patterns.has(pattern)) {
           patterns.add(pattern);
           reinforced.push(`Padrão viral detectado: ${pattern}`);
         }
       });
     });
 
     const updatedDNA: EditorialDNA = {
       ...currentDNA,
       style_keywords: Array.from(themes).slice(0, 20),
       top_hooks_patterns: Array.from(patterns).slice(0, 15),
       last_learned_at: new Date().toISOString(),
     };
 
     await this.saveDNA(userId, updatedDNA);
 
     // Log de sincronização (silencioso se não houver mudanças relevantes)
     if (reinforced.length > 0) {
       await this.logEvolution(userId, currentDNA, updatedDNA, {
         reinforced,
         penalized: [],
         delta: "DNA sincronizado com Trend + Viral Engine."
       });
     }
 
     return updatedDNA;
   },
 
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

  /** Dispara download do DNA atual como arquivo .json versionado */
  exportDNA(dna: EditorialDNA) {
    const payload: DNAFile = {
      format: DNA_FILE_FORMAT,
      version: DNA_FILE_VERSION,
      exported_at: new Date().toISOString(),
      dna,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    a.href = url;
    a.download = `acelera-dna-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  /** Modelo (template) preenchível com instruções inline */
  downloadTemplate() {
    const template: DNAFile = {
      format: DNA_FILE_FORMAT,
      version: DNA_FILE_VERSION,
      _instructions: {
        dominant_objective: `Escolha um: ${Object.keys(OBJECTIVES).join(" | ")}`,
        avg_intensity: "Número de 1.0 (leve) a 3.0 (agressivo)",
        style_keywords: "Lista de 3 a 10 palavras que definem seu estilo. Ex: editorial, premium, confrontador",
        top_hooks_patterns: "Lista de padrões de gancho recorrentes. Ex: 'A verdade sobre...', 'Pare de...'",
        evolution_score: "Deixe 0 — será recalculado conforme você valida Top Performers",
        visual_preferences: "Materiais, iluminação e composição visual recorrentes",
        vocabulary_expansion: "Vocabulário próprio da marca. Ex: 'patrimônio', 'protocolo', 'ativo'",
      },
      dna: { ...DEFAULT_DNA },
    };
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "acelera-dna-modelo.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  /** Lê arquivo, valida e importa o DNA para o usuário atual */
  async importDNA(userId: string, file: File): Promise<{ dna: EditorialDNA; warnings: string[] }> {
    const text = await file.text();
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("Arquivo inválido: JSON malformado.");
    }
    if (!parsed || parsed.format !== DNA_FILE_FORMAT) {
      throw new Error("Formato não reconhecido. Use um arquivo exportado do Acelera IA.");
    }
    const incoming = parsed.dna || {};
    const warnings: string[] = [];

    // Validações
    let dominant: Objective | null = null;
    if (incoming.dominant_objective && OBJECTIVES[incoming.dominant_objective as Objective]) {
      dominant = incoming.dominant_objective;
    } else if (incoming.dominant_objective) {
      warnings.push(`Objetivo "${incoming.dominant_objective}" desconhecido — ignorado.`);
    }

    const intensityRaw = Number(incoming.avg_intensity);
    const intensity = Number.isFinite(intensityRaw)
      ? Math.min(3, Math.max(1, intensityRaw))
      : DEFAULT_DNA.avg_intensity;

    const sanitizeList = (arr: unknown, max = 20): string[] =>
      Array.isArray(arr)
        ? arr.filter((s) => typeof s === "string" && s.trim().length > 0)
            .map((s) => (s as string).trim().slice(0, 80))
            .slice(0, max)
        : [];

    const merged: EditorialDNA = {
      ...DEFAULT_DNA,
      ...incoming,
      dominant_objective: dominant,
      avg_intensity: intensity,
      style_keywords: sanitizeList(incoming.style_keywords),
      top_hooks_patterns: sanitizeList(incoming.top_hooks_patterns),
      vocabulary_expansion: sanitizeList(incoming.vocabulary_expansion, 50),
      evolution_score: Math.min(100, Math.max(0, Number(incoming.evolution_score) || 0)),
      visual_preferences: {
        ...DEFAULT_DNA.visual_preferences,
        ...(incoming.visual_preferences || {}),
        preferred_materials: sanitizeList(incoming.visual_preferences?.preferred_materials),
      },
      last_learned_at: new Date().toISOString(),
    };

    const previous = await this.getDNA(userId);
    await this.saveDNA(userId, merged);
    await this.logEvolution(userId, previous, merged, {
      reinforced: [
        "DNA importado de arquivo externo",
        ...(dominant ? [`Objetivo dominante: ${dominant}`] : []),
        ...(merged.style_keywords.length ? [`${merged.style_keywords.length} palavras-chave aplicadas`] : []),
      ],
      penalized: [],
      delta: "DNA Editorial substituído via importação manual.",
    });

    return { dna: merged, warnings };
  },
};