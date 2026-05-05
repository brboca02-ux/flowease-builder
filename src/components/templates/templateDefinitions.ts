import type { AppNode } from "@/store/workflowStore";
import type { Edge } from "@xyflow/react";

 export interface Template {
   id: string;
   emoji: string;
   title: string;
   description: string;
   setupTime: string;
   flow: string[];
   nodes: AppNode[];
   edges: Edge[];
   niche_tags?: string[];
 }
 
  export const NICHE_MAPPING: Record<string, string[]> = {
    "marketing": ["social_media", "marketing"],
    "presença digital": ["social_media", "marketing"],
    "jurídico": ["judicial", "legal"],
    "contabilidade": ["tax", "legal"],
    "saúde": ["health", "medical"],
    "estética": ["beauty", "aesthetic"],
    "imobiliário": ["real_estate"],
    "educação": ["education", "journalist"],
    "tecnologia": ["tech", "saas"],
    "financeiro": ["finance"],
    "comércio local": ["local_business"],
    "serviços": ["services"],
    "consultoria": ["consulting"],
    "recuperacao de credito": ["debt_recovery", "finance"], // backward compatibility
    "direito bancario": ["judicial", "legal"], // backward compatibility
    "tributario": ["tax", "legal"], // backward compatibility
  };

export const TEMPLATES: Template[] = [
  {
     id: "journalist",
     emoji: "📰",
     title: "Jornalista Automático",
     description: "Lê RSS, resume com IA e publica no Instagram via Buffer.",
     setupTime: "2 min",
     flow: ["RSS", "OpenAI", "Sheets", "Instagram"],
     niche_tags: ["journalist", "education"],
    nodes: [
      {
        id: "j1",
        type: "appNode",
        position: { x: 60, y: 140 },
        data: {
          type: "rss",
          title: "Watch RSS Feed",
          subtitle: "Sua fonte de notícias",
          status: "Every 20 min",
          config: { url: "https://news.seudominio.com/rss", frequency: "20m" },
        },
      },
      {
        id: "j2",
        type: "appNode",
        position: { x: 380, y: 140 },
        data: {
          type: "openai",
          title: "Resumir com GPT-4",
          subtitle: "Tom engajante",
          config: { model: "gpt-4o-mini", temperature: 0.7 },
        },
      },
      {
        id: "j3",
        type: "appNode",
        position: { x: 720, y: 140 },
        data: {
          type: "googleSheets",
          title: "Add Row",
          subtitle: "Posts publicados",
          config: { sheetId: "demo-sheet", tab: "Posts" },
        },
      },
      {
        id: "j4",
        type: "socialPublisher",
        position: { x: 1060, y: 140 },
        data: {
          type: "socialPublisher",
          title: "Create Post",
          subtitle: "Buffer → Instagram",
          config: { caption: "{{summary}}" },
        },
      },
    ],
    edges: [
      { id: "ej1-2", source: "j1", target: "j2", type: "animated" },
      { id: "ej2-3", source: "j2", target: "j3", type: "animated" },
      { id: "ej3-4", source: "j3", target: "j4", type: "animated" },
    ],
  },
  {
     id: "pinterest-repost",
     emoji: "📌",
     title: "Repostagem Pinterest",
     description: "Captura novos pins e cria posts no WordPress automaticamente.",
     setupTime: "3 min",
     flow: ["Pinterest", "OpenAI", "WordPress"],
     niche_tags: ["social_media", "marketing"],
    nodes: [
      {
        id: "p1",
        type: "appNode",
        position: { x: 80, y: 160 },
        data: {
          type: "pinterest",
          title: "Watch Pinterest Pins",
          subtitle: "Board: Inspirações",
          config: { boardId: "inspirations" },
        },
      },
      {
        id: "p2",
        type: "appNode",
        position: { x: 420, y: 160 },
        data: {
          type: "openai",
          title: "Gerar descrição SEO",
          subtitle: "GPT-4",
          config: { model: "gpt-4o-mini" },
        },
      },
      {
        id: "p3",
        type: "appNode",
        position: { x: 760, y: 160 },
        data: {
          type: "wordpress",
          title: "Create WP Post",
          subtitle: "Status: draft",
          config: { siteUrl: "https://blog.demo.com" },
        },
      },
    ],
    edges: [
      { id: "ep1-2", source: "p1", target: "p2", type: "animated" },
      { id: "ep2-3", source: "p2", target: "p3", type: "animated" },
    ],
  },
  {
     id: "authority-strategy",
     emoji: "👑",
     title: "Estratégia de Autoridade",
     description: "Posts polêmicos, mentalidade e prova social para atrair alto ticket.",
     setupTime: "1 min",
     flow: ["OpenAI", "Instagram"],
     niche_tags: ["finance", "marketing", "consulting", "services"],
    nodes: [
      {
        id: "a1",
        type: "appNode",
        position: { x: 80, y: 160 },
        data: {
          type: "openai",
          title: "Gerar Conteúdo disruptivo",
          subtitle: "Estilo Autoridade / Antônio",
          config: { 
            model: "gpt-4o-mini", 
            temperature: 0.8,
            system: "Você é um mentor de negócios de alto sucesso. Seu tom é direto, assertivo e às vezes polêmico. Fale de mentalidade, resultados reais e verdades difíceis."
          },
        },
      },
      {
        id: "a2",
        type: "socialPublisher",
        position: { x: 420, y: 160 },
        data: {
          type: "socialPublisher",
          title: "Schedule Post",
          subtitle: "Buffer → Instagram",
          config: { profile: "Instagram Business" },
        },
      },
    ],
    edges: [
      { id: "ea1-2", source: "a1", target: "a2", type: "animated" },
    ],
  },
  {
     id: "weekly-schedule",
     emoji: "📅",
     title: "Agenda Semanal",
     description: "Toda segunda-feira gera um post inspiracional e agenda no Buffer.",
     setupTime: "1 min",
     flow: ["Schedule", "OpenAI", "Buffer"],
     niche_tags: ["marketing", "social_media"],
    nodes: [
      {
        id: "s1",
        type: "appNode",
        position: { x: 80, y: 160 },
        data: {
          type: "schedule",
          title: "Schedule",
          subtitle: "Mondays at 9am",
          config: { cron: "0 9 * * 1" },
        },
      },
      {
        id: "s2",
        type: "appNode",
        position: { x: 420, y: 160 },
        data: {
          type: "openai",
          title: "Gerar Post Motivacional",
          subtitle: "GPT-4",
          config: { model: "gpt-4o-mini", temperature: 0.9 },
        },
      },
      {
        id: "s3",
        type: "socialPublisher",
        position: { x: 760, y: 160 },
        data: {
          type: "socialPublisher",
          title: "Schedule Post",
          subtitle: "Buffer → Instagram",
          config: { profile: "Instagram Business" },
        },
      },
    ],
    edges: [
      { id: "es1-2", source: "s1", target: "s2", type: "animated" },
      { id: "es2-3", source: "s2", target: "s3", type: "animated" },
    ],
  },
];
