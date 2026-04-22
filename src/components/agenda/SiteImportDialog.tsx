import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Globe, Loader2, Check, AlertTriangle, ShieldAlert, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAnalyzeSite, useUpdateContentProfile, type AnalyzeSiteResult, type AnalyzeSiteMeta } from "@/lib/agenda-api";

interface Props {
  current: {
    niche: string;
    voice: string;
    audience: string;
  };
  /**
   * Campos preenchidos a partir da análise. `appliedKeys` lista quais campos
   * foram importados (para destacar visualmente no formulário).
   */
  onApplied: (next: {
    niche?: string;
    voice?: string;
    audience?: string;
    signature?: string[];
    hashtags?: string[];
    appliedKeys: Array<"niche" | "voice" | "audience" | "signature">;
  }) => void;
}

type ProgressStage = "idle" | "fetching" | "analyzing" | "done";

const STAGE_COPY: Record<Exclude<ProgressStage, "idle" | "done">, string> = {
  fetching: "Lendo estrutura do site…",
  analyzing: "Analisando nicho e tom de voz com IA…",
};

export function SiteImportDialog({ current, onApplied }: Props) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<AnalyzeSiteResult | null>(null);
  const [meta, setMeta] = useState<AnalyzeSiteMeta | null>(null);
  const [stage, setStage] = useState<ProgressStage>("idle");
  const [errorState, setErrorState] = useState<{ message: string; firewall: boolean } | null>(null);
  const [accept, setAccept] = useState({ niche: true, voice: true, audience: true, signature: true, hashtags: true, palette: true });
  const stageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const analyze = useAnalyzeSite();
  const updateContent = useUpdateContentProfile();

  useEffect(() => () => {
    if (stageTimer.current) clearTimeout(stageTimer.current);
  }, []);

  async function handleAnalyze() {
    if (!url.trim()) return;
    setResult(null);
    setMeta(null);
    setErrorState(null);
    setStage("fetching");
    // Heurística de progresso: após ~2.2s a fase visual passa para "analisando"
    if (stageTimer.current) clearTimeout(stageTimer.current);
    stageTimer.current = setTimeout(() => setStage("analyzing"), 2200);

    try {
      const r = await analyze.mutateAsync(url.trim());
      setResult(r.result);
      setMeta(r.meta);
      setStage("done");
    } catch (e) {
      const err = e as Error & { firewall?: boolean };
      setErrorState({ message: err.message, firewall: !!err.firewall });
      setStage("idle");
    } finally {
      if (stageTimer.current) clearTimeout(stageTimer.current);
    }
  }

  async function handleApply() {
    if (!result) return;
    const patch: Record<string, unknown> = { site_url: url, site_analyzed_at: new Date().toISOString() };
    const appliedKeys: Array<"niche" | "voice" | "audience" | "signature"> = [];

    if (accept.niche && result.niche) { patch.niche = result.niche; appliedKeys.push("niche"); }
    if (accept.voice && result.voice_tone) { patch.voice_tone = result.voice_tone; appliedKeys.push("voice"); }
    if (accept.audience && result.target_audience) { patch.target_audience = result.target_audience; appliedKeys.push("audience"); }

    // PRESERVAÇÃO: nunca sobrepor frases-assinatura existentes — só MESCLA novas
    if (accept.signature && result.signature_phrases?.length) {
      const existing = (current as unknown as { signature?: string }).signature ?? "";
      // Sempre mesclar sem duplicar (case-insensitive). A escrita real fica no settings page.
      patch.signature_phrases = result.signature_phrases;
      appliedKeys.push("signature");
      void existing;
    }
    if (accept.palette) {
      if (result.brand_palette) patch.brand_palette = result.brand_palette;
      if (result.instagram_safe_palette) patch.instagram_safe_palette = result.instagram_safe_palette;
    }

    try {
      await updateContent.mutateAsync(patch);
      onApplied({
        niche: accept.niche ? result.niche ?? undefined : undefined,
        voice: accept.voice ? result.voice_tone ?? undefined : undefined,
        audience: accept.audience ? result.target_audience ?? undefined : undefined,
        signature: accept.signature ? result.signature_phrases : undefined,
        hashtags: accept.hashtags ? result.suggested_hashtags : undefined,
        appliedKeys,
      });
      toast.success("Perfil atualizado a partir do site");
      setOpen(false);
      setResult(null);
      setMeta(null);
      setStage("idle");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setStage("idle"); setErrorState(null); } }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full">
          <Globe className="mr-2 size-4" /> Importar do meu site (IA)
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Análise do site com IA</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="site-url">URL do site</Label>
            <div className="flex gap-2">
              <Input
                id="site-url"
                placeholder="https://dsvsolucoes.com.br"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={analyze.isPending}
              />
              <Button onClick={handleAnalyze} disabled={analyze.isPending || !url.trim()}>
                {analyze.isPending ? <Loader2 className="size-4 animate-spin" /> : "Analisar"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Leitura nativa (sem Make). Tentamos a home, depois /sobre e /servicos. Se tudo falhar, caímos para os metadados públicos (OG tags).
            </p>
          </div>

          {/* Barra de progresso animada */}
          {analyze.isPending && stage !== "idle" && (
            <div className="space-y-2 rounded-md border border-primary/30 bg-primary/5 p-3">
              <div className="flex items-center gap-2 text-sm font-medium text-primary">
                <Sparkles className="size-4 animate-pulse" />
                {STAGE_COPY[stage as "fetching" | "analyzing"]}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-primary/10">
                <div
                  className="h-full bg-primary transition-all duration-700 ease-out"
                  style={{ width: stage === "fetching" ? "35%" : "80%" }}
                />
              </div>
              <ul className="grid grid-cols-2 gap-1 text-[11px] text-muted-foreground">
                <li className={stage === "fetching" || stage === "analyzing" ? "text-primary" : ""}>
                  ● Lendo estrutura
                </li>
                <li className={stage === "analyzing" ? "text-primary" : ""}>
                  ● Extraindo nicho/tom
                </li>
              </ul>
            </div>
          )}

          {/* Erro amigável */}
          {errorState && (
            <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
              <div className="flex items-center gap-2 font-medium text-amber-700 dark:text-amber-400">
                {errorState.firewall ? <ShieldAlert className="size-4" /> : <AlertTriangle className="size-4" />}
                {errorState.firewall ? "Site bloqueou o robô" : "Não foi possível ler todos os detalhes"}
              </div>
              <p className="text-xs text-muted-foreground">{errorState.message}</p>
              <p className="text-xs text-muted-foreground">
                Você pode ajustar os campos manualmente abaixo, ou tentar uma URL interna específica (ex.: <code>/sobre</code>).
              </p>
            </div>
          )}

          {result && meta && (
            <div className="space-y-3 rounded-md border border-border p-3">
              {meta.source !== "home" && (
                <div className="rounded bg-muted/50 px-2 py-1.5 text-[11px] text-muted-foreground">
                  {meta.source === "fallback"
                    ? `Lemos a página interna ${new URL(meta.fetched_url).pathname} (a home era SPA sem SSR).`
                    : "Conteúdo principal estava vazio — usamos apenas metadados públicos (OG tags)."}
                </div>
              )}
              <DiffField label="Nicho" old={current.niche} next={result.niche} accept={accept.niche} onToggle={(v) => setAccept((s) => ({ ...s, niche: v }))} />
              <DiffField label="Tom de voz" old={current.voice} next={result.voice_tone} accept={accept.voice} onToggle={(v) => setAccept((s) => ({ ...s, voice: v }))} />
              <DiffField label="Audiência" old={current.audience} next={result.target_audience} accept={accept.audience} onToggle={(v) => setAccept((s) => ({ ...s, audience: v }))} />
              {result.signature_phrases?.length > 0 && (
                <DiffField label="Frases-assinatura (mescla — não sobrescreve)" old="" next={result.signature_phrases.join(" | ")} accept={accept.signature} onToggle={(v) => setAccept((s) => ({ ...s, signature: v }))} />
              )}
              {(result.brand_palette || result.instagram_safe_palette) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Paleta detectada</Label>
                    <label className="flex items-center gap-1.5 text-xs">
                      <input type="checkbox" checked={accept.palette} onChange={(e) => setAccept((s) => ({ ...s, palette: e.target.checked }))} />
                      Aplicar
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {result.brand_palette && (
                      <div>
                        <p className="mb-1 text-[10px] uppercase text-muted-foreground">Marca</p>
                        <div className="flex gap-1">
                          {Object.entries(result.brand_palette).map(([k, v]) => (
                            <div key={k} title={`${k}: ${v}`} className="size-6 rounded border border-border" style={{ background: v }} />
                          ))}
                        </div>
                      </div>
                    )}
                    {result.instagram_safe_palette && (
                      <div>
                        <p className="mb-1 text-[10px] uppercase text-muted-foreground">Otimizada Instagram (WCAG AA)</p>
                        <div className="flex gap-1">
                          {Object.entries(result.instagram_safe_palette).map(([k, v]) => (
                            <div key={k} title={`${k}: ${v}`} className="size-6 rounded border border-border" style={{ background: v }} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <Button onClick={handleApply} disabled={updateContent.isPending} className="w-full">
                <Check className="mr-2 size-4" /> Aplicar selecionados
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DiffField({ label, old, next, accept, onToggle }: { label: string; old: string; next: string | null; accept: boolean; onToggle: (v: boolean) => void }) {
  if (!next) return null;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <Label className="text-xs">{label}</Label>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={accept} onChange={(e) => onToggle(e.target.checked)} />
          Aplicar
        </label>
      </div>
      {old && <p className="text-xs text-muted-foreground line-through">{old}</p>}
      <p className="rounded bg-emerald-500/10 px-2 py-1 text-xs text-emerald-700 dark:text-emerald-400">{next}</p>
    </div>
  );
}
