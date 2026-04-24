/**
 * Mock data — Bloco 5 Revisão Humana.
 * UI-only por enquanto: nenhum hook real, nenhuma chamada de API.
 * Quando o backend estiver pronto, substituir MOCK_REVISAO_ITEMS por
 * `useDrafts() + usePendingApproval()` mantendo o mesmo formato.
 */

export type RevisaoStatus = "gerado" | "em_revisao" | "pronto";
export type RevisaoFormat = "Instagram Feed" | "Stories" | "Reels" | "Carrossel";

export type RevisaoItem = {
  id: string;
  thumbnail: string;
  title: string;
  copy: string;
  format: RevisaoFormat;
  category: string;
  status: RevisaoStatus;
  generatedMinutesAgo: number;
  prompt: string;
  alerts?: string[];
};

export const STATUS_META: Record<
  RevisaoStatus,
  { label: string; dot: string; chip: string; icon: string }
> = {
  gerado: {
    label: "Gerado",
    dot: "bg-violet-400",
    chip: "border-violet-400/40 bg-violet-500/10 text-violet-200",
    icon: "📦",
  },
  em_revisao: {
    label: "Precisa revisão",
    dot: "bg-amber-400",
    chip: "border-amber-400/40 bg-amber-500/10 text-amber-200",
    icon: "⚠",
  },
  pronto: {
    label: "Pronto",
    dot: "bg-emerald-400",
    chip: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200",
    icon: "✓",
  },
};

const PROMPT_BASE =
  "Criar criativo de anúncio Instagram (1:1) com identidade visual da campanha. Manter consistência de marca, hierarquia visual e legibilidade da headline. Estilo profissional, alto impacto, persuasivo. Texto sempre em PT-BR, nítido, sem lorem ipsum nem watermarks.";

export const MOCK_REVISAO_ITEMS: RevisaoItem[] = [
  // ===== 12 GERADOS =====
  {
    id: "g-01",
    thumbnail: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400&q=80",
    title: "Promoção Verão",
    copy: "🌴 VERÃO COM ATÉ 50% OFF\n\nA temporada mais quente do ano merece preços mais quentes ainda. Aproveite descontos imperdíveis em toda a coleção.\n\nCorre que é por tempo limitado!",
    format: "Instagram Feed",
    category: "Promoção",
    status: "gerado",
    generatedMinutesAgo: 120,
    prompt: `${PROMPT_BASE}\n\nFoco: liquidação de verão com urgência e desconto agressivo.`,
  },
  {
    id: "g-02",
    thumbnail: "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=400&q=80",
    title: "Dica de Café",
    copy: "☕ Comece o dia com energia\n\nUm bom café é mais que uma bebida — é um ritual. Veja como escolher os grãos certos para o seu paladar.",
    format: "Stories",
    category: "Dica",
    status: "gerado",
    generatedMinutesAgo: 180,
  prompt: `${PROMPT_BASE}\n\nFoco: educacional sobre café especial.`,
  },
  {
    id: "g-03",
    thumbnail: "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&q=80",
    title: "Motivação Fitness",
    copy: "FOCO. FORÇA. DISCIPLINA.\n\nResultados todos os dias começam dentro de você. Bora treinar?",
    format: "Instagram Feed",
    category: "Motivacional",
    status: "gerado",
    generatedMinutesAgo: 240,
    prompt: `${PROMPT_BASE}\n\nFoco: mindset de treino, alta energia.`,
  },
  {
    id: "g-04",
    thumbnail: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400&q=80",
    title: "Burger Especial",
    copy: "🍔 HOJE É DIA DE BURGER\n\nBlend artesanal, pão brioche, queijo derretido. Peça já o seu pelo delivery.",
    format: "Stories",
    category: "Promoção",
    status: "gerado",
    generatedMinutesAgo: 300,
    prompt: `${PROMPT_BASE}\n\nFoco: comida apetitosa, CTA delivery.`,
  },
  {
    id: "g-05",
    thumbnail: "https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=400&q=80",
    title: "Lookbook Outono",
    copy: "Tons quentes, texturas suaves.",
    format: "Carrossel",
    category: "Moda",
    status: "gerado",
    generatedMinutesAgo: 360,
    prompt: `${PROMPT_BASE}\n\nFoco: moda outono, paleta terrosa.`,
    alerts: ["Copy curta demais (<80 chars)"],
  },
  {
    id: "g-06",
    thumbnail: "https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=400&q=80",
    title: "Viagem dos Sonhos",
    copy: "🗺️ O mundo está esperando por você\n\nMontanhas, praias, cidades históricas — qual será o seu próximo destino?",
    format: "Reels",
    category: "Inspiração",
    status: "gerado",
    generatedMinutesAgo: 420,
    prompt: `${PROMPT_BASE}\n\nFoco: aspiracional viagem, vídeo cinemático.`,
  },
  {
    id: "g-07",
    thumbnail: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&q=80",
    title: "Receita Rápida",
    copy: "Massa em 15 minutos: ingredientes simples, sabor de restaurante.",
    format: "Reels",
    category: "Receita",
    status: "gerado",
    generatedMinutesAgo: 480,
    prompt: `${PROMPT_BASE}\n\nFoco: receita prática, passo a passo.`,
  },
  {
    id: "g-08",
    thumbnail: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=400&q=80",
    title: "Café da Manhã",
    copy: "🥐 A primeira refeição do dia merece atenção. Confira nossas combinações.",
    format: "Instagram Feed",
    category: "Dica",
    status: "gerado",
    generatedMinutesAgo: 540,
    prompt: `${PROMPT_BASE}\n\nFoco: café da manhã saudável.`,
  },
  {
    id: "g-09",
    thumbnail: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&q=80",
    title: "Frutas da Estação",
    copy: "Saiba quais frutas estão no auge agora — mais sabor e menor preço.",
    format: "Carrossel",
    category: "Educativo",
    status: "gerado",
    generatedMinutesAgo: 600,
    prompt: `${PROMPT_BASE}\n\nFoco: educacional sobre sazonalidade.`,
  },
  {
    id: "g-10",
    thumbnail: "https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=400&q=80",
    title: "Sobremesa do Mês",
    copy: "🍰 Doce de leite com avelãs — apenas em outubro.",
    format: "Stories",
    category: "Promoção",
    status: "gerado",
    generatedMinutesAgo: 660,
    prompt: `${PROMPT_BASE}\n\nFoco: produto sazonal, escassez temporal.`,
  },
  {
    id: "g-11",
    thumbnail: "https://images.unsplash.com/photo-1466637574441-749b8f19452f?w=400&q=80",
    title: "Vegetais Frescos",
    copy: "Direto da horta para sua mesa.",
    format: "Instagram Feed",
    category: "Branding",
    status: "gerado",
    generatedMinutesAgo: 720,
    prompt: `${PROMPT_BASE}\n\nFoco: posicionamento orgânico/natural.`,
    alerts: ["Sem CTA explícito"],
  },
  {
    id: "g-12",
    thumbnail: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400&q=80",
    title: "Coffee Lovers",
    copy: "☕ Para quem ama café de verdade. Conheça nossas variedades premium.",
    format: "Reels",
    category: "Branding",
    status: "gerado",
    generatedMinutesAgo: 780,
    prompt: `${PROMPT_BASE}\n\nFoco: comunidade de café, premium.`,
  },

  // ===== 5 EM REVISÃO =====
  {
    id: "r-01",
    thumbnail: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?w=400&q=80",
    title: "Treino em Casa",
    copy: "Sem academia? Sem desculpa.",
    format: "Reels",
    category: "Motivacional",
    status: "em_revisao",
    generatedMinutesAgo: 90,
    prompt: `${PROMPT_BASE}\n\nFoco: treino caseiro, sem equipamentos.`,
    alerts: ["Copy curta demais (<80 chars)", "Sem CTA explícito"],
  },
  {
    id: "r-02",
    thumbnail: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=400&q=80",
    title: "Coleção Inverno",
    copy: "Aconchego e estilo para os dias frios. Confira a nova linha.",
    format: "Carrossel",
    category: "Moda",
    status: "em_revisao",
    generatedMinutesAgo: 150,
    prompt: `${PROMPT_BASE}\n\nFoco: coleção sazonal, sofisticação.`,
    alerts: ["Headline pouco impactante"],
  },
  {
    id: "r-03",
    thumbnail: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&q=80",
    title: "Estúdio Aberto",
    copy: "Visite nosso novo espaço.",
    format: "Stories",
    category: "Evento",
    status: "em_revisao",
    generatedMinutesAgo: 210,
    prompt: `${PROMPT_BASE}\n\nFoco: convite para visita ao estúdio.`,
    alerts: ["Falta data/hora do evento"],
  },
  {
    id: "r-04",
    thumbnail: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400&q=80",
    title: "Tênis Novo",
    copy: "🔥 Lançamento que você esperava. Confira agora.",
    format: "Instagram Feed",
    category: "Lançamento",
    status: "em_revisao",
    generatedMinutesAgo: 270,
    prompt: `${PROMPT_BASE}\n\nFoco: lançamento de produto, urgência.`,
    alerts: ["Hashtags genéricas demais"],
  },
  {
    id: "r-05",
    thumbnail: "https://images.unsplash.com/photo-1572286258217-215cf8e667e1?w=400&q=80",
    title: "Skincare Routine",
    copy: "Manhã, tarde e noite — a rotina ideal para sua pele.",
    format: "Carrossel",
    category: "Educativo",
    status: "em_revisao",
    generatedMinutesAgo: 330,
    prompt: `${PROMPT_BASE}\n\nFoco: rotina de skincare em 3 etapas.`,
    alerts: ["Falta menção a produtos específicos"],
  },

  // ===== 3 PRONTOS =====
  {
    id: "p-01",
    thumbnail: "https://images.unsplash.com/photo-1551782450-a2132b4ba21d?w=400&q=80",
    title: "Combo Família",
    copy: "👨‍👩‍👧 COMBO FAMÍLIA POR R$ 79,90\n\n2 burgers grandes + 2 fritas + 4 refrigerantes. Promoção válida até domingo. Peça pelo app e ganhe sobremesa grátis!",
    format: "Instagram Feed",
    category: "Promoção",
    status: "pronto",
    generatedMinutesAgo: 60,
    prompt: `${PROMPT_BASE}\n\nFoco: combo familiar, valor agregado, deadline.`,
  },
  {
    id: "p-02",
    thumbnail: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80",
    title: "Bowl Saudável",
    copy: "🥗 Almoço leve, saboroso e nutritivo.\n\nMonte seu bowl com 5 ingredientes à escolha. Entrega em até 30min na sua região.",
    format: "Stories",
    category: "Saudável",
    status: "pronto",
    generatedMinutesAgo: 75,
    prompt: `${PROMPT_BASE}\n\nFoco: refeição saudável, customização, delivery rápido.`,
  },
  {
    id: "p-03",
    thumbnail: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&q=80",
    title: "Workshop Gratuito",
    copy: "🎓 WORKSHOP GRATUITO ONLINE\n\nDescubra como criar conteúdo que vende. Sábado, 10h. Vagas limitadas — garanta a sua agora!",
    format: "Reels",
    category: "Evento",
    status: "pronto",
    generatedMinutesAgo: 100,
    prompt: `${PROMPT_BASE}\n\nFoco: lead magnet, evento educacional, escassez.`,
  },
];

export function formatRelativeTime(minutes: number): string {
  if (minutes < 60) return `${minutes}min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.round(hours / 24);
  return `${days}d`;
}
