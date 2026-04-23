import type { ContentCategory, PostType } from "@/lib/agenda-api";

export interface DSVTemplate {
  id: string;
  category: ContentCategory;
  post_type: PostType;
  name: string;
  hook: string;
  caption: string;
  hashtags: string[];
}

export const DSV_TEMPLATES: DSVTemplate[] = [
  {
    id: "dsv-mito-divida",
    category: "educational",
    post_type: "carousel",
    name: "Mito da Dívida Paga",
    hook: "Limpe o nome ANTES de quitar",
    caption: `🚨 MITO QUE TRAVA SEU CRÉDITO

"Só posso limpar meu nome depois de pagar tudo." — ERRADO.

Na DSV Soluções, retiramos seu nome dos órgãos de proteção ANTES da quitação total da dívida. Isso te dá fôlego para:
✅ Conseguir crédito de novo
✅ Comprar parcelado
✅ Renegociar com mais força

👉 Chama no Direct para um diagnóstico grátis.`,
    hashtags: ["#NomeLimpo", "#RecuperacaoDeCredito", "#DSVSolucoes"],
  },
  {
    id: "dsv-checkup-credito",
    category: "sales",
    post_type: "feed",
    name: "Checkup Crédito Express",
    hook: "Diagnóstico grátis em 5 min",
    caption: `🔍 CHECKUP DE CRÉDITO EXPRESS — GRÁTIS

Você sabe exatamente quanto deve, para quem, e quanto isso está travando seu score?

Em 5 minutos no WhatsApp, mostramos:
1. Onde seu nome está negativado
2. Qual a estratégia mais rápida para limpar
3. Quanto você economiza renegociando com a DSV

👉 Manda "DIAGNÓSTICO" no Direct.`,
    hashtags: ["#LimpaNome", "#DSVSolucoes", "#RecuperacaoDeCredito"],
  },
  {
    id: "dsv-trava-score",
    category: "engagement",
    post_type: "feed",
    name: "O que trava seu Score?",
    hook: "Qual destes você tem?",
    caption: `❓ ENQUETE: o que mais trava seu Score hoje?

A) Nome negativado
B) Cartão estourado
C) Cheque sem fundo antigo
D) Empréstimo atrasado

Comenta a letra aqui embaixo 👇

(Quem responder vai ganhar um diagnóstico personalizado no Direct.)`,
    hashtags: ["#ScoreSerasa", "#DSVSolucoes", "#FinancasPessoais"],
  },
  {
    id: "dsv-vida-nova",
    category: "inspirational",
    post_type: "reels",
    name: "Vida Nova, Nome Limpo",
    hook: "Recomeço financeiro de verdade",
    caption: `💚 VIDA NOVA COMEÇA COM NOME LIMPO

Em 2024, mais de 200 famílias voltaram a ter crédito com a gente.

Não é mágica. É processo. É a DSV cuidando da sua dívida enquanto você cuida da sua vida.

Se você tá lendo isso agora pensando "será que ainda dá tempo?" — dá. Sempre dá.`,
    hashtags: ["#RecomecoFinanceiro", "#NomeLimpo", "#DSVSolucoes"],
  },
  {
    id: "dsv-manual-protocolo",
    category: "educational",
    post_type: "carousel",
    name: "Manual do Protocolo",
    hook: "Pagamento ANTES do protocolo",
    caption: `📋 REGRA DE OURO DA DSV

❌ Empresa que te pede para protocolar o nome ANTES do pagamento da causa = cuidado.
✅ Na DSV: o pagamento da nossa taxa vem ANTES de protocolar a retirada do nome.

Por quê? Garantia para você:
• Sem promessa vazia
• Processo formalizado
• Resultado contratual

Atendimento sério desde o primeiro contato.`,
    hashtags: ["#TransparenciaDSV", "#LimpaNome", "#DSVSolucoes"],
  },
  {
    id: "dsv-limpeza-rapida",
    category: "sales",
    post_type: "reels",
    name: "Limpeza em 24h/48h",
    hook: "Urgência na limpeza",
    caption: `⚡ NOME LIMPO EM 24h a 48h

Sim, é possível. Para a maioria dos casos, conseguimos retirar o nome dos cadastros restritivos em até 48 horas após o pagamento da nossa taxa.

Quer comprar parcelado no fim de semana? Quer pegar empréstimo na segunda?

⏰ Contrate até quinta, esteja com o nome limpo na sexta.

👉 Direct ou WhatsApp da bio.`,
    hashtags: ["#NomeLimpoEmHoras", "#DSVSolucoes", "#RecuperacaoDeCredito"],
  },
];
