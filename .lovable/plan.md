

# Plano: Atalhos + Veracidade do Setup Make

Refino do plano anterior com 3 incrementos: ícone, destino do banner, e veracidade textual ("Make.com" no lugar de "Buffer"). Mais uma melhoria de estado para o banner sumir instantaneamente após sucesso do teste.

## Mudança 1 — Ícone `PlugZap` no tab "Setup Make"

**Arquivo:** `src/routes/agenda.tsx`

- Linha 18: trocar `Webhook` por `PlugZap` no import de `lucide-react`.
- Linha 54: trocar `icon: Webhook` por `icon: PlugZap` na entrada do tab.

Sem mudar label, rota ou posição na barra.

## Mudança 2 — Banner: destino + texto + nome correto

**Arquivo:** `src/components/agenda/BufferConnectionBanner.tsx`

Reescrever o banner para refletir a realidade (Make.com, não Buffer) e levar direto ao formulário visual:

- Texto atual: *"Buffer não conectado. Posts ficam como rascunho/agendado mas não vão para o Instagram."*
- Texto novo: *"Integração Make.com não conectada. Posts ficam como rascunho mas não vão para o Instagram."*
- Link `Configurar`: `/agenda/settings` → `/agenda/setup-make`.
- Cor amarela, ícone `AlertTriangle` e estrutura geral mantidos.

Renomear arquivo NÃO faz parte do escopo (evita refator amplo de imports). O componente continua se chamando `BufferConnectionBanner` internamente — apenas o conteúdo passa a ser preciso. Um rename pode ser feito numa próxima passada.

## Mudança 3 — Banner some instantaneamente após teste OK

**Arquivos:** 
- `src/components/agenda/MakeIntegrationForm.tsx` (ou onde o `MakeStatusCard` é orquestrado dentro do formulário)
- `src/lib/agenda-api.ts` (descobrir a query key de `useProfile`)

Hoje o banner só some quando `profile.buffer_connected = true`. Após o teste de webhook retornar 200, vamos invalidar a query do perfil para que o React Query refaça a busca e o banner desapareça sem reload manual.

Implementação:

1. No `MakeIntegrationForm`, no callback de sucesso do teste (`onSuccess` da mutation que chama `/api/public/hooks/test-make-webhook`), executar:
   ```ts
   await queryClient.invalidateQueries({ queryKey: ["profile"] });
   ```
   (a chave exata será confirmada inspecionando `useProfile` em `src/lib/agenda-api.ts` durante a implementação).

2. Garantir que o endpoint `test-make-webhook.ts` continue retornando o JSON com `ok: true` para o front saber que pode invalidar.

Caso o backend ainda não esteja marcando `buffer_connected = true` após um teste bem-sucedido, isso fica como observação para uma próxima iteração — esta passada foca apenas em invalidar a cache para que qualquer atualização de estado vinda do backend apareça imediatamente.

## Fora de escopo (sugestões adiadas)

Os incrementos a seguir do "Assessor Pro" são bons mas não cabem nesta passada cirúrgica — sugiro pedir em mensagens separadas:

- Banner intermediário laranja ("Quase lá! Falta testar"): exige novo estado (URL preenchida mas teste não rodado) — vale como passada própria.
- Terminal de logs no acordeão "Avançado" com sugestões automáticas para erro 410: requer schema novo de logs de tentativas — vale como feature dedicada.
- Validações de campo via Gemini Flash: é overkill para validar URL de webhook (regex resolve em microssegundos sem custo de API).

## Arquivos afetados

| Ação | Arquivo |
|---|---|
| editar (2 linhas) | `src/routes/agenda.tsx` |
| editar (~3 linhas) | `src/components/agenda/BufferConnectionBanner.tsx` |
| editar (~5 linhas) | `src/components/agenda/MakeIntegrationForm.tsx` |

Sem novas dependências, sem migrations, sem novos componentes, sem mudança de schema.

## Resultado esperado

1. Aba "Setup Make" exibe ícone `PlugZap` (raio dentro de plug).
2. Banner amarelo agora diz "Make.com" e o botão "Configurar" leva direto a `/agenda/setup-make`.
3. Após "Enviar Teste" retornar sucesso, o React Query refaz o fetch do perfil — se o backend marcou como conectado, o banner some na hora, sem F5.

