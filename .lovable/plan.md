## Exportar/Importar DNA Editorial + Modelo Preenchível

Adicionar fluxo completo para o usuário **exportar** seu DNA Editorial como arquivo `.json`, **importar** em outra conta/projeto e baixar um **modelo (template) preenchível** para criar um DNA do zero manualmente.

### 1. Estender `src/lib/dna-engine.ts`

Adicionar três funções:

- `exportDNA(dna)` → gera objeto versionado:
  ```json
  {
    "format": "acelera-dna",
    "version": 1,
    "exported_at": "ISO date",
    "dna": { dominant_objective, avg_intensity, style_keywords, evolution_score, ... }
  }
  ```
  Dispara download via `Blob` + `URL.createObjectURL` como `acelera-dna-YYYYMMDD.json`.

- `importDNA(userId, file)` → lê arquivo, valida `format === "acelera-dna"` e schema mínimo (Zod-like manual), faz merge com `DEFAULT_DNA` (campos faltantes preenchidos), salva via `saveDNA` e cria entrada em `dna_evolution_logs` com `delta: "DNA importado de arquivo externo"` e `reinforced` listando o que veio do import.

- `getDNATemplate()` → retorna um JSON de modelo **com campos vazios + comentários de instrução** (em campo `_instructions`), pronto para o usuário preencher manualmente. Inclui valores aceitos para cada campo (lista de objetivos, range de intensidade, exemplos de keywords).

### 2. Atualizar `src/components/acelera/EditorialDNAPanel.tsx`

**Bonus:** o arquivo atual está quebrado — há um bloco JSX (linhas 38–85) fora do `return`, antes da declaração de `handleSync`. Corrigir movendo esse bloco para dentro do JSX retornado, logo após o grid de keywords.

Adicionar barra de ações com 3 botões (ícones discretos, estética sóbria que o usuário já validou):
- **Exportar DNA** (`Download` icon) → chama `exportDNA(dna)`.
- **Importar DNA** (`Upload` icon) → abre `<input type="file" accept=".json">` oculto, ao selecionar chama `importDNA` e re-busca dados; toast de sucesso/erro.
- **Baixar Modelo** (`FileText` icon) → baixa `acelera-dna-modelo.json` com campos vazios e instruções inline.

Confirmação antes de importar: `AlertDialog` avisando que o DNA atual será substituído (mas o histórico de evolução é preservado, pois o import gera um novo log).

### 3. Modelo de DNA preenchível (`acelera-dna-modelo.json`)

Estrutura entregue ao usuário:
```json
{
  "format": "acelera-dna",
  "version": 1,
  "_instructions": {
    "dominant_objective": "Escolha um: autoridade | polemica | venda | prova_social | lifestyle | educacao",
    "avg_intensity": "Número de 1.0 (leve) a 3.0 (agressivo)",
    "style_keywords": "Lista de 3-10 palavras que descrevem seu estilo. Ex: editorial, premium, confrontador",
    "evolution_score": "Deixe 0 — será calculado conforme você valida Top Performers",
    "tone_notes": "Texto livre opcional descrevendo voz/tom"
  },
  "dna": {
    "dominant_objective": "",
    "avg_intensity": 2.0,
    "style_keywords": [],
    "evolution_score": 0,
    "tone_notes": "",
    "last_learned_at": null
  }
}
```

### 4. Validação na importação

- Rejeitar se `format !== "acelera-dna"`.
- Coagir `avg_intensity` para [1, 3].
- `dominant_objective` precisa estar em `OBJECTIVES`; senão cai para `null` e avisa via toast.
- `style_keywords` truncado em 20 itens, strings sanitizadas.
- Sem alteração de schema no banco — usa coluna `editorial_dna` existente em `user_content_profile`.

### Fora de escopo
- Compartilhamento via link público (só arquivo local).
- Versionamento histórico de DNAs importados (somente o último vigora; histórico fica no `dna_evolution_logs`).
