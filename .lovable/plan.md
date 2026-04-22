

# Fix: trocar media_url do payload de teste por imagem estática real

O Instagram rejeita `placehold.co/1080x1080/png?text=...` porque a URL tem query string e é servida via redirect, sem extensão `.png` no path. Vou trocar por um asset estático hospedado no domínio publicado do projeto, com extensão `.png` literal e sem parâmetros.

## Mudanças

### 1. Criar asset `public/og-test-1080.png`

PNG 1080×1080 gerado via `sharp` (executado localmente como script único, não em runtime do Worker). Conteúdo:

- Fundo: gradiente sólido nas cores da DSV Soluções (azul/verde institucional)
- Logo DSV centralizada (wordmark "DSV SOLUÇÕES" em tipografia bold branca)
- Subtítulo: "Recuperação de Crédito · Joinville/SC"
- Selo discreto no rodapé: "Imagem de teste · Lovable × Make.com"

A pasta `public/` hoje só tem `favicon.ico` — preciso criar o arquivo. Será servido em:

- `https://flow-bloom-automations.lovable.app/og-test-1080.png` (published)
- `https://id-preview--f02a7ec3-...lovable.app/og-test-1080.png` (preview)

### 2. Editar `src/routes/api/public/hooks/test-make-webhook.ts` (linha 72)

```diff
-  media_url: "https://placehold.co/1080x1080/png?text=Lovable+Test",
+  media_url: "https://flow-bloom-automations.lovable.app/og-test-1080.png",
```

A URL escolhida atende a todos os critérios do Instagram Graph API:
- HTTPS ✅
- Termina estritamente em `.png` ✅
- Sem query string nem fragment ✅
- Servida estaticamente, sem redirect (Cloudflare CDN do Lovable) ✅
- Pública, sem auth ✅
- Domínio estável (não muda se o projeto for renomeado, pois é o domínio publicado atual)

## Por que o domínio publicado e não o de preview

O preview (`id-preview--...`) muda se o ID mudar e exige que a build esteja ativa. O domínio publicado (`flow-bloom-automations.lovable.app`) é estável enquanto o projeto estiver publicado, que é o estado em que faz sentido testar a integração com o Make em produção.

## Fora de escopo

- `MakeMappingTable.tsx` mostra `"https://..."` apenas como JSON ilustrativo — sem mudança.
- O payload real do auto-pilot (`auto-pilot-tick.ts`) usa a `media_url` que vem de `instagram_posts` — não é afetado.
- O validador HEAD que existe na `MakeMappingTable` continua avisando se posts reais tiverem URL não pública.

## Arquivos afetados

| Ação | Arquivo |
|---|---|
| criar | `public/og-test-1080.png` (1080×1080, ~30–80 KB) |
| editar (1 linha) | `src/routes/api/public/hooks/test-make-webhook.ts` |

Sem migrations, sem novas dependências em runtime (sharp roda só no script de geração local), sem mudança de schema.

## Resultado esperado

Próximo clique em "Enviar Teste" → Make recebe payload válido → módulo Instagram do Make consegue buscar a imagem (HTTP 200, `Content-Type: image/png`) → publicação de teste sai de fato em vez de falhar com "media URL not accessible".

