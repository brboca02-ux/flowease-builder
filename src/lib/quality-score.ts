/**
 * Hybrid quality score: 60 pts deterministic heuristics + 40 pts AI.
 * Heuristics here, AI evaluation called separately.
 */

 export type TipType = "hook" | "question" | "cta" | "hashtags" | "structure";
 
 export interface Tip {
   type: TipType;
   text: string;
 }
 
export interface ScoreBreakdown {
  hook: { score: number; max: 15; label: string };
  question: { score: number; max: 10; label: string };
  cta: { score: number; max: 10; label: string };
  hashtags: { score: number; max: 15; label: string };
  structure: { score: number; max: 10; label: string };
  visual?: { score: number; max: 20; label: string };
  total: number;
  max: 80;
  tips: Tip[];
}

const CTA_REGEX =
  /\b(comente|comenta|salve|salva|marque|marca|clique|click|link na bio|compartilhe|compartilha|envia|envie|responda|responde|deixe seu|baixe|baixa|inscreva|inscreve|siga|siga|acesse|acessa)\b/i;

const HOOK_NUMBER = /\b\d+\b/;
const HOOK_QUESTION = /\?/;

export function scoreCaption(caption: string, hashtags: string[]): ScoreBreakdown {
   const tips: Tip[] = [];

  // Hook (first 125 chars)
  const hookText = caption.slice(0, 125);
  let hookScore = 0;
  let hookLabel = "Sem hook detectado";
  if (HOOK_NUMBER.test(hookText)) {
    hookScore = 15;
    hookLabel = "Número no início (forte)";
  } else if (HOOK_QUESTION.test(hookText)) {
    hookScore = 12;
    hookLabel = "Pergunta no início";
  } else if (hookText.length >= 30) {
    hookScore = 8;
    hookLabel = "Frase de abertura presente";
  } else {
     tips.push({ type: "hook", text: "Comece com um número, pergunta ou afirmação forte nos primeiros 125 chars." });
  }

  // Question in body
  let questionScore = 0;
  let questionLabel = "Nenhuma pergunta";
  if (HOOK_QUESTION.test(caption.slice(125))) {
    questionScore = 10;
    questionLabel = "Pergunta engajadora";
  } else {
     tips.push({ type: "question", text: "Inclua uma pergunta direta ao público para gerar comentários." });
  }

  // CTA
  let ctaScore = 0;
  let ctaLabel = "Sem CTA";
  if (CTA_REGEX.test(caption)) {
    ctaScore = 10;
    ctaLabel = "CTA detectado";
  } else {
     tips.push({ type: "cta", text: 'Adicione um CTA claro: "comente", "salve", "compartilhe".' });
  }

  // Hashtags diversity
  const total = hashtags.length;
  let hashtagsScore = 0;
  let hashtagsLabel = `${total} hashtags`;
  if (total === 0) {
     tips.push({ type: "hashtags", text: "Adicione 8-15 hashtags com volumes variados." });
  } else if (total < 5) {
    hashtagsScore = 5;
     tips.push({ type: "hashtags", text: "Use mais hashtags (mín. 8) variando volume: nicho + médio + amplo." });
  } else if (total <= 15) {
    hashtagsScore = 15;
    hashtagsLabel = `${total} hashtags (boa diversidade)`;
  } else if (total <= 30) {
    hashtagsScore = 10;
    hashtagsLabel = `${total} hashtags (acima do ideal)`;
     tips.push({ type: "hashtags", text: "Acima de 15 hashtags pode parecer spam. Reduza para 8-15." });
  } else {
    hashtagsScore = 0;
    hashtagsLabel = `${total} hashtags (limite IG ultrapassado)`;
     tips.push({ type: "hashtags", text: "Instagram aceita no máximo 30 hashtags. Reduza." });
  }

  // Structure
  const breakLines = (caption.match(/\n\s*\n/g) ?? []).length;
  const lines = caption.split("\n").filter(Boolean);
  const longBlock = lines.some((l) => l.length > 280);
  let structureScore = 0;
  let structureLabel = "Bloco único";
  if (breakLines >= 2 && !longBlock) {
    structureScore = 10;
    structureLabel = "Estrutura escaneável";
  } else if (breakLines >= 1) {
    structureScore = 6;
    structureLabel = "Quebras parciais";
     tips.push({ type: "structure", text: "Quebre em parágrafos curtos (≤4 linhas) e use espaçamento." });
  } else {
     tips.push({ type: "structure", text: "Quebre o texto em parágrafos curtos com linhas em branco." });
  }

  const totalScore =
    hookScore + questionScore + ctaScore + hashtagsScore + structureScore;

  return {
    hook: { score: hookScore, max: 15, label: hookLabel },
    question: { score: questionScore, max: 10, label: questionLabel },
    cta: { score: ctaScore, max: 10, label: ctaLabel },
    hashtags: { score: hashtagsScore, max: 15, label: hashtagsLabel },
    structure: { score: structureScore, max: 10, label: structureLabel },
    total: totalScore,
    max: 60,
    tips,
  };
}
