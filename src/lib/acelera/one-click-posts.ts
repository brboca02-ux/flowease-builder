import { Objective } from "@/lib/objective-engine";
import { generateHashtags, suggestCTA } from "@/lib/creative-analysis";
import { RevisaoFormat } from "@/components/acelera/revisao-humana-mock";

export interface GeneratedOneClickPost {
  id: string;
  title: string;
  copy: string;
  cta: string;
  hashtags: string[];
  format: RevisaoFormat;
  status: "draft";
}

const ANGLE_TEMPLATES: Record<string, string[]> = {
  authority: [
    "O segredo que ninguém te conta sobre {topic}.",
    "Por que a maioria falha em {topic} (e como ser a exceção).",
    "Minha jornada real com {topic}: o que aprendi no campo de batalha."
  ],
  sales: [
    "A oportunidade que você esperava para dominar {topic}.",
    "Como parei de perder tempo e comecei a lucrar com {topic}.",
    "O método testado para acelerar seus resultados em {topic} hoje."
  ],
  education: [
    "Guia rápido: 3 passos para simplificar {topic}.",
    "O que você precisa saber sobre {topic} antes de começar.",
    "Desmistificando {topic}: o que é verdade e o que é mito."
  ],
  engagement: [
    "Qual sua maior dúvida sobre {topic}? Respondo nos comentários.",
    "Concorda ou discorda? Minha visão polêmica sobre {topic}.",
    "Marque alguém que precisa ouvir isso sobre {topic} hoje."
  ],
  relationship: [
    "Bastidores: como eu aplico {topic} na minha rotina real.",
    "Um café e uma conversa sincera sobre {topic}.",
    "O que me motiva a continuar focado em {topic} todos os dias."
  ]
};

export function generateOneClickPosts(
  topic: string,
  objective: string,
  format: string
): GeneratedOneClickPost[] {
  const posts: GeneratedOneClickPost[] = [];
  const angles = ANGLE_TEMPLATES[objective] || ANGLE_TEMPLATES.authority;
  
  // Mapeamento de formatos para o tipo RevisaoFormat
  const availableFormats: RevisaoFormat[] = ["Instagram Feed", "Stories", "Reels", "Carrossel"];
  const selectedFormats: RevisaoFormat[] = format === "Misto" 
    ? availableFormats 
    : [format as RevisaoFormat];

  for (let i = 0; i < 10; i++) {
    const angleIdx = i % angles.length;
    const formatIdx = i % selectedFormats.length;
    const currentFormat = selectedFormats[formatIdx];
    const rawTitle = angles[angleIdx].replace("{topic}", topic);
    
    const copy = `Neste post vamos falar sobre ${topic}.\n\n` +
      `Muitas pessoas perguntam como lidar com os desafios de ${topic} no dia a dia. ` +
      `A verdade é que exige estratégia, consistência e o uso das ferramentas certas.\n\n` +
      `Este é o post #${i + 1} focado em ${objective}.`;

    posts.push({
      id: crypto.randomUUID(),
      title: rawTitle,
      copy: copy,
      cta: suggestCTA(copy, objective as Objective),
      hashtags: generateHashtags(copy, topic),
      format: currentFormat,
      status: "draft"
    });
  }

  return posts;
}
