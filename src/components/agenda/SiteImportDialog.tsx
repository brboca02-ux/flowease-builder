import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Globe, Loader2, Check } from "lucide-react";
import { toast } from "sonner";
import { useAnalyzeSite, useUpdateContentProfile, type AnalyzeSiteResult } from "@/lib/agenda-api";

interface Props {
  current: {
    niche: string;
    voice: string;
    audience: string;
  };
  onApplied: (next: { niche?: string; voice?: string; audience?: string; signature?: string[]; hashtags?: string[] }) => void;
}

export function SiteImportDialog({ current, onApplied }: Props) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<AnalyzeSiteResult | null>(null);
  const [accept, setAccept] = useState({ niche: true, voice: true, audience: true, signature: true, hashtags: true, palette: true });

  const analyze = useAnalyzeSite();
  const updateContent = useUpdateContentProfile();

  async function handleAnalyze() {
    if (!url.trim()) return;
    setResult(null);
    try {
      const r = await analyze.mutateAsync(url.trim());
      setResult(r);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function handleApply() {
    if (!result) return;
    const patch: Record<string, unknown> = { site_url: url, site_analyzed_at: new Date().toISOString() };
    if (accept.niche && result.niche) patch.niche = result.niche;
    if (accept.voice && result.voice_tone) patch.voice_tone = result.voice_tone;
    if (accept.audience && result.target_audience) patch.target_audience = result.target_audience;
    if (accept.signature && result.signature_phrases?.length) patch.signature_phrases = result.signature_phrases;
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
      });
      toast.success("Perfil atualizado a partir do site");
      setOpen(false);
      setResult(null);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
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
              />
              <Button onClick={handleAnalyze} disabled={analyze.isPending || !url.trim()}>
                {analyze.isPending ? <Loader2 className="size-4 animate-spin" /> : "Analisar"}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">A IA lê seu site (10–20s) e sugere nicho, tom e paleta. Você revisa antes de salvar.</p>
          </div>

          {result && (
            <div className="space-y-3 rounded-md border border-border p-3">
              <DiffField label="Nicho" old={current.niche} next={result.niche} accept={accept.niche} onToggle={(v) => setAccept((s) => ({ ...s, niche: v }))} />
              <DiffField label="Tom de voz" old={current.voice} next={result.voice_tone} accept={accept.voice} onToggle={(v) => setAccept((s) => ({ ...s, voice: v }))} />
              <DiffField label="Audiência" old={current.audience} next={result.target_audience} accept={accept.audience} onToggle={(v) => setAccept((s) => ({ ...s, audience: v }))} />
              {result.signature_phrases?.length > 0 && (
                <DiffField label="Frases-assinatura" old="" next={result.signature_phrases.join(" | ")} accept={accept.signature} onToggle={(v) => setAccept((s) => ({ ...s, signature: v }))} />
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
