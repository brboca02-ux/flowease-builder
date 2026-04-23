# Quick Actions de "Pain Injection" nos Rascunhos

Hoje os botões **Mais Agressivo / Aumentar a Dor / Direto e Vendedor / Curva do Medo / Menos bonito** só existem em `/agenda/aprovacao`. Você está em `/agenda/rascunhos` — ou seja, o lugar certo para **trabalhar a munição antes de agendar**, mas a injeção de gatilhos não chega aqui. Vou levar.

## O que muda na tela `/agenda/rascunhos`

Cada card de rascunho ganha uma faixa nova de ações abaixo dos botões existentes (Editar / Agendar / Duplicar / Excluir):

```text
┌─ Rascunho · "Sair do Vermelho" ────────────────────┐
│ 📝 Sem agendamento                                 │
│ Conteúdo educativo para quem está endividado...    │
│                                                    │
│ [ Editar ] [ Agendar ] [ Duplicar ] [ Excluir ]    │
│                                                    │
│ 🔥 Refinar para conversão (DSV Pain Injection)     │
│ [💀 Curva do Medo] [⚡ Mais Agressivo]             │
│ [🩸 Aumentar a Dor] [🎯 Direto e Vendedor]         │
│ [✂️ Menos Bonito] [💡 3 Hooks]                     │
└────────────────────────────────────────────────────┘
```

Cores e ícones idênticos aos da tela de Aprovação para a Danielly reconhecer o padrão.

## Como cada botão se comporta

Clicar em qualquer um dos 5 botões de tom:

1. Chama `useRegeneratePost({ post_id, hint })` — mesma edge function já em produção.
2. Abre o **CompareDialog** (diff palavra-a-palavra entre versão atual e versão refinada pela IA).
3. Você decide entre **3 ações** dentro do dialog:
  - **Substituir rascunho** → atualiza o próprio rascunho (mantém `status='draft'` e `scheduled_at=null` — sem risco de disparo).
  - **Salvar como nova variação** → usa `useDuplicateAsDraft` para criar um segundo rascunho ao lado, preservando o original (acumula munição).
  - **Cancelar** → fecha sem mexer.

Botão **💡 3 Hooks** abre um popover com 3 títulos alternativos agressivos (via `useGenerateHeadlines`); clique em qualquer um aplica como novo `title` do rascunho.

## Garantias de segurança

- Toda atualização passa por `useUpdatePost` forçando `status: "draft"` e `scheduled_at: null` — impossível disparar acidentalmente para o Make enquanto você experimenta tons.
- Estado `regenerating` por card: o botão clicado vira spinner; os outros ficam desabilitados naquele card até a IA responder.
- Toast de sucesso sempre indica o caminho: *"Versão agressiva salva como rascunho · veja abaixo"* ou *"Rascunho atualizado · CTA mais direto"*.

## Heurísticas inteligentes (bônus do plano anterior, agora aplicadas aqui também)

Acima da faixa de botões aparece um chip discreto quando a IA detecta oportunidade óbvia:

- Caption sem palavra de urgência (`agora|hoje|últim|vagas|48h|antes que`) → chip âmbar: *"Faltou gatilho de urgência — clique em Mais Agressivo."*
- Caption com 3+ termos institucionais (`solução, atendimento, serviço, qualidade, profissional`) → chip rosa: *"Tom institucional — clique em Aumentar a Dor."*

Os chips são apenas indicadores; não fazem nada sozinhos — sempre é a Danielly quem decide.

## Detalhes técnicos


| Arquivo                                      | Alteração                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/routes/agenda.rascunhos.tsx`            | Adicionar imports de `useRegeneratePost`, `useApplyRegenerate`, `useDuplicateAsDraft`, `useGenerateHeadlines`, `RegenerateResult`, `RegenerateHint`. Estado `compareData` por página. Renderizar nova faixa de Pain Injection em cada card. Renderizar `CompareDialog` (extrair como componente compartilhado — ver abaixo). |
| `src/components/agenda/PainInjectionBar.tsx` | **Novo.** Componente reutilizável com os 6 botões + heurísticas de chip. Recebe `post: Post`, `onRegenerated(result)`, `onHeadlinesPicked(title)`. Encapsula loading state e toasts. Usa as hooks já existentes.                                                                                                             |
| `src/components/agenda/CompareDialog.tsx`    | **Novo.** Extrai o dialog de diff atualmente inline em `agenda.aprovacao.tsx` (linhas que usam `diffWords`). Aceita props `open`, `data`, `onReplace`, `onSaveAsVariation`, `onCancel`. Botão "Salvar como variação" usa `useDuplicateAsDraft` com `overrides` da versão `next`.                                             |
| `src/routes/agenda.aprovacao.tsx`            | Refatorar para usar os novos `PainInjectionBar` e `CompareDialog` — comportamento idêntico ao atual, só DRY. Garante que ambas as telas evoluem juntas.                                                                                                                                                                      |
| `src/lib/agenda-api.ts`                      | Sem mudança de API — apenas confirmar que `useUpdatePost` aceita `patch: { title, caption, hashtags }` para o "Substituir rascunho" (já aceita).                                                                                                                                                                             |


Nenhuma migration, nenhuma edge function nova — toda a inteligência já está deployada. É puramente trazer o mesmo poder para a tela onde você está agora.

## Resultado esperado

1. Em `/agenda/rascunhos`, cada card mostra a faixa dourada/navy de Pain Injection.
2. Você pode pegar um rascunho neutro de "Sair do Vermelho", clicar em **Aumentar a Dor**, ver o diff, e escolher entre sobrescrever ou guardar a versão agressiva como segundo rascunho.
3. Quando finalmente clicar em **Agendar**, vai com a versão mais vendedora — sem nunca ter passado pelo risco de disparo durante a experimentação.
4. A tela `/agenda/aprovacao` continua funcionando idêntica, agora compartilhando o mesmo componente.  
  
1. ADICIONE “SIGNIFICADO COMERCIAL” NA IMAGEM
  Sua imagem precisa responder em 1 segundo:
  👉 “isso é sobre mim?”
  Exemplos que faltaram:
  - score baixo
  - nome negativado
  - limite bloqueado
  - recusa de crédito
  ---
  ## 2. CAMADA DE TENSÃO VISUAL
  Sua imagem está “limpa demais”.
  Adicione:
  - rachaduras
  - pressão (correntes tensionadas)
  - luz mais dramática
  - sensação de “quase quebrando”
  ---
  ## 3. CONTRASTE DE SITUAÇÃO (isso converte MUITO)
  Antes vs depois na mesma imagem:
  Exemplo:
  - metade escuro (preso)
  - metade iluminado (liberto)
  ---
  ## 4. ELEMENTO HUMANO (game changer)
  Hoje:  
  👉 objeto (chave)
  Melhor:  
  👉 consequência humana
  Ex:
  - mão segurando a chave
  - sombra de alguém preso
  - silhueta tentando sair
  ---
  ## 5. ESPAÇO PRA COPY (ESSENCIAL)
  Você já fez isso bem (topo livre)
  Agora falta:  
  👉 instruir a IA a pensar no texto junto
  ---
  # 💣 PROMPT EVOLUÍDO (NÍVEL PROFISSIONAL)
  Usa isso na sua ferramenta como modelo de prompt:
  ```
  Create a high-conversion advertising visual for financial recovery / debt clearing.

  Style:
  dark navy blue (#0A1F44) and polished gold (#C9A227), cinematic lighting, ultra realistic 3D render, premium and dramatic.

  Scene:
  A heavy locked vault surrounded by tight chains under extreme tension, some chains already cracking.

  A golden key is actively unlocking it, with subtle glow.

  Add emotional tension:
  - chains stretching as if about to break
  - small sparks or fractures
  - contrast between darkness (left) and light (right)

  Add human element (subtle):
  - shadow or silhouette behind the vault
  - or a hand interacting with the key

  Composition:
  - leave clean space for headline
  - strong central focus

  Mood:
  urgent, emotional, liberation, pressure, financial struggle turning into freedom

  Avoid:
  generic, corporate, static compositions

  Goal:
  make the viewer feel:
  “I need to fix my financial life NOW”
  ```

TESTE  em carroseis

# PROMPT ULTRA-REFINADO - 3D AD FINANCEIRA (MÁXIMA CONVERSÃO)

```

CRIE VISUAL PUBLICITÁRIO 3D ULTRA-REALISTA para "LIBERAÇÃO FINANCEIRA / QUITAÇÃO DE DÍVIDAS" - conversão explosiva.

## 🎨 PALETA EXATA

- **DOMINANTE**: Navy profundo #0A1F44 (80%)

- **ACENTO**: Gold polido #C9A227 (15%) 

- **DETALHES**: Branco metálico #F5F5F5 (5%)

- **SOMBRA**: Preto carvão #000000

## 🌌 CENÁRIO CENTRAL (FOCO 100%)

**COFRE PESADO DE AÇO (2x2m)** travado com 8 **CORRENTES GROSAS** (#1.5cm diâmetro) sob **TENSO EXTREMO**:

- 4 correntes **ESTICANDO VISIVELMENTE** (deformadas, elos alongados)

- 2 elos **QUEBRANDO** - **FAÍSCAS VOANDO** + **FRATURAS BRANCAS**

- Correntes **ANCORADAS** em chão rachado de concreto industrial

## 🔑 ELEMENTO HERÓI

**CHAVE DOURADA GIGANTE** (30cm) **ATIVAMENTE GIRANDO** na fechadura:

- **BRILHO SUTIL** emanando (gold #C9A227 com bloom)

- **PARTÍCULAS DE PÓ** escapando da fechadura

- **VAPOR FRIO** saindo (efeito cinematic)

## 😰 TENSO EMOCIONAL (CRÍTICO)

```

DARK SIDE (ESQUERDA 40%):

├── Vault 70% escuro (#0A1F44)

├── Correntes tensas = SOFRIMENTO FINANCEIRO

├── Sombras profundas = DÍVIDA ESMAGADORA

├── Chão rachado = VIDA QUEBRADA

LIGHT SIDE (DIREITA 40%):  

├── Luz dramática vazando da fechadura

├── Correntes quebrando = LIBERDADE

├── Partículas douradas flutuando = RIQUEZA

└── Silhueta humana emergindo (mão + ombro)

```

## 👤 HUMANO SUTIL (EMOÇÃO)

**MÃO MASCULINA** (pele realista, veias tensas) **SEGURANDO CHAVE**:

- Unhas sujas (luta real)

- Pulseira gasta (vida dura)

- **SOMBRA DRAMÁTICA** projetada no cofre

- Posição: 45° direita, tensão muscular visível

## 📐 COMPOSIÇÃO PERFEITA

```

CROWD-PLEASER RULE:

          [HEADLINE SPACE 20%]

                 ↑

[40% DARK]  COFRE+CHAVE  [40% LIGHT]

                 ↓

           [CTA SPACE 15%]

FOCO CENTRAL: fechadura + chave (rule of thirds)

```

## 💡 ILUMINAÇÃO CINEMATICA

```

3 LIGHTS SETUP:

1. KEY LIGHT: Dourada #C9A227 (45° direita, dramatic rim)

2. RIM LIGHT: Branco frio (trás cofre, separa do BG)

3. FILL LIGHT: Navy suave (20% intensidade, preserva sombras)

+ LENS FLARE sutil na chave

+ DEPTH OF FIELD: f/2.8 (cofre nítido, BG suave)

```

## 🕒 MOOD & URGÊNCIA

```

EMOÇÃO ALVO: "MINHA VIDA FINANCEIRA VAI EXPLODIR - PRECISO DISSO AGORA!"

- Chains CREPITANDO (motion blur)

- Sparks voando (3-5 partículas)

- Vapor + pó = MOVIMENTO

- Contraste 10:1 (dramático)

```

## 🚫 EVITAR ABSOLUTAMENTE

```

❌ Stock photo vibe

❌ Logotipos visíveis  

❌ Texto no visual

❌ Simetria perfeita

❌ Cores pastéis

❌ Estático (SEM MOVIMENTO)

```

## 📱 ESPECIFICAÇÕES TÉCNICAS

```

Formato: 16:9 (1920x1080)

Resolução: 4K render

Estilo: Octane/Blender ultra-realista

Camera: 35mm, leve angulo baixo (power pose)

File: PNG transparente + MP4 10s loop

```

## 🎯 CALL TO ACTION IMPLÍCITO

Espaço limpo **SUPERIOR 20%** (headline: "QUEBRE SUAS CORRENTES HOJE")

Espaço limpo **INFERIOR 15%** (CTA: "COMECE AGORA")

**OBJETIVO**: Espectador sentir pânico financeiro + esperança imediata = CLIQUE AGORA.

RENDERE EM 3D PHOTO-REALISTA. Sem concessões.

```

**COPIE → COLE → Midjourney/DALL-E** = Visual que converte 3x mais 💰🔥  
