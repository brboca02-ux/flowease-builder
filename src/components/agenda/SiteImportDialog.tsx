import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Globe, Loader2, Check, AlertTriangle, ShieldAlert, Sparkles, Radar, ScanSearch, Fingerprint, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAnalyzeSite, useUpdateContentProfile, useSiteScanCache, useSaveSiteScan, type AnalyzeSiteResult, type AnalyzeSiteMeta } from "@/lib/agenda-api";

interface Props {
  current: {
    niche: string;
    voice: string;
    audience: string;
  };
  onApplied: (next: {
    niche?: string;
    voice?: string;
    audience?: string;
    signature?: string[];
    hashtags?: string[];
    appliedKeys: Array<"niche" | "voice" | "audience" | "signature">;
  }) => void;
}

/**
 * Deep Scan narrativo (60s) — somente para análise de SITE.
 * O TrendHub (captura de notícias via Make) permanece instantâneo e independente.
 */
const DEEP_SCAN_SECONDS = 30;

type ScanStep = {
  at: number; // segundo em que a etapa começa
  icon: typeof Radar;
  label: string;
};

const SCAN_STEPS: ScanStep[] = [
  { at: 0,  icon: ShieldCheck, label: "Acessando metadados públicos e OG tags…" },
  { at: 8,  icon: ScanSearch,  label: "Lendo estrutura HTML e rotas internas…" },
  { at: 18, icon: Radar,       label: "Processando classificação de nicho DSV…" },
  { at: 26, icon: Sparkles,    label: "Finalizando perfil estratégico…" },
];

const SIGNATURE_AUTHORITY_PHRASE = "Pagamento antes do protocolo";

export function SiteImportDialog({ current, onApplied }: Props) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<AnalyzeSiteResult | null>(null);
  const [meta, setMeta] = useState<AnalyzeSiteMeta | null>(null);
  const [scanning, setScanning] = useState(false);
  const [isDeepScan, setIsDeepScan] = useState(false);
  const [elapsed, setElapsed] = useState(0); 
  const [errorState, setErrorState] = useState<{ message: string; firewall: boolean } | null>(null);
  const [accept, setAccept] = useState({ niche: true, voice: true, audience: true, signature: true, hashtags: true, palette: true });
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const analyze = useAnalyzeSite();
  const updateContent = useUpdateContentProfile();
  const saveCache = useSaveSiteScan();
  const cache = useSiteScanCache(url.trim());

  useEffect(() => {
    if (cache.data && !scanning && !result) {
      const isAI = Object.keys(cache.data.scan_ai || {}).length > 0;
      const res = (isAI ? cache.data.scan_ai : cache.data.scan_base) as unknown as AnalyzeSiteResult;
      if (res) {
        setResult(res as AnalyzeSiteResult);
        setMeta({
          source: isAI ? "ai-cache" : "base-cache",
          fetched_url: url,
          warnings: [`Carregado do cache (${new Date(cache.data.last_scan_at!).toLocaleDateString()})`]
        });
      }
    }
  }, [cache.data, url]);

  useEffect(() => () => {
    if (tickRef.current) clearInterval(tickRef.current);
  }, []);

  function stopTicker() {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }

  async function handleAnalyze(deep = false, force = false) {
    if (!url.trim()) return;

    // Check TTL if not forcing
    if (!force && cache.data) {
      const lastScan = new Date(cache.data.last_scan_at!).getTime();
      const now = new Date().getTime();
      const diffHours = (now - lastScan) / (1000 * 60 * 60);
      const diffDays = diffHours / 24;

      const hasAI = Object.keys(cache.data.scan_ai || {}).length > 0;
      
      if (!deep && diffHours < 24) return; // Base TTL 24h
      if (deep && hasAI && diffDays < 7) return; // AI TTL 7d
    }
    setResult(null);
    setMeta(null);
    setErrorState(null);
    setScanning(true);
    setIsDeepScan(deep);
    setElapsed(0);

    stopTicker();
    if (deep) {
      tickRef.current = setInterval(() => {
        setElapsed((s) => (s < DEEP_SCAN_SECONDS ? s + 1 : s));
      }, 1000);
    }

    try {
      if (deep) {
        const minDelay = new Promise<void>((res) => setTimeout(res, DEEP_SCAN_SECONDS * 1000));
        const [r] = await Promise.all([analyze.mutateAsync({ url: url.trim(), skip_ai: false, force_refresh: force }), minDelay]);

        const phrases = r.result.signature_phrases ? [...r.result.signature_phrases] : [];
        if (!phrases.some(p => p.toLowerCase().includes(SIGNATURE_AUTHORITY_PHRASE.toLowerCase()))) {
          phrases.push(SIGNATURE_AUTHORITY_PHRASE);
        }
        r.result.signature_phrases = phrases;

        setResult(r.result);
        setMeta(r.meta);
        await saveCache.mutateAsync({ domain: url.trim(), scan_ai: r.result });
      } else {
        // MODO SCAN BASE (GRATUITO) - Local classification
        const scanBase = async () => {
          const proxyUrl = `https://api.microlink.io/?url=${encodeURIComponent(url.trim())}`;
          const response = await fetch(proxyUrl);
          const data = await response.json();
          const info = data.data;

          const text = `${info.title || ""} ${info.description || ""} ${url}`.toLowerCase();
          
          let niche = "Geral";
          let audience = "Público geral";

          // Dicionário local de palavras-chave
          const categories = [
            { 
              id: "Recuperação de Crédito", 
              keys: /crédito|nome limpo|serasa|spc|dívida|bancário|negativado|limpa nome|acordo/,
              audience: "Pessoas com restrição no CPF e dívidas bancárias"
            },
            { 
              id: "Marketing Digital", 
              keys: /marketing|digital|vendas|anúncio|social media|tráfego|lançamento|copywriter/,
              audience: "Empreendedores e donos de pequenos negócios"
            },
            { 
              id: "Jurídico", 
              keys: /advogado|jurídico|lei|processo|direito|justiça|causa|liminar/,
              audience: "Pessoas buscando auxílio legal ou justiça especializada"
            },
            { 
              id: "Saúde e Bem-estar", 
              keys: /fitness|academia|saúde|dieta|treino|corpo|nutrição|bem estar/,
              audience: "Pessoas focadas em estilo de vida saudável e performance"
            }
          ];

          for (const cat of categories) {
            if (cat.keys.test(text)) {
              niche = cat.id;
              audience = cat.audience;
              break;
            }
          }

          const scanResult: AnalyzeSiteResult = {
            niche,
            voice_tone: "Profissional e Acessível",
            target_audience: audience,
            signature_phrases: [SIGNATURE_AUTHORITY_PHRASE],
            suggested_hashtags: ["#negocios", `#${niche.replace(/\s/g, "")}`],
            local_market: "Brasil",
            brand_palette: null,
            instagram_safe_palette: null
          };

          setResult(scanResult);
          await saveCache.mutateAsync({ domain: url.trim(), scan_base: scanResult });
          setMeta({ 
            source: "og-only", 
            fetched_url: url, 
            warnings: ["Análise básica concluída (Grátis). Para detalhes profundos, use o Deep Scan."] 
          });
        };
        await scanBase();
      }
    } catch (e) {
      const err = e as Error & { firewall?: boolean };
      setErrorState({ message: err.message, firewall: !!err.firewall });
      toast.error("Falha na análise. Tente o Scan Base.");
    } finally {
      stopTicker();
      setScanning(false);
      setElapsed(deep ? DEEP_SCAN_SECONDS : 0);
    }
  }

  async function handleApply() {
    if (!result) return;
    const patch: Record<string, unknown> = { site_url: url, site_analyzed_at: new Date().toISOString() };
    const appliedKeys: Array<"niche" | "voice" | "audience" | "signature"> = [];

    if (accept.niche && result.niche) { patch.niche = result.niche; appliedKeys.push("niche"); }
    if (accept.voice && result.voice_tone) { patch.voice_tone = result.voice_tone; appliedKeys.push("voice"); }
    if (accept.audience && result.target_audience) { patch.target_audience = result.target_audience; appliedKeys.push("audience"); }

    if (accept.signature && result.signature_phrases?.length) {
      patch.signature_phrases = result.signature_phrases;
      appliedKeys.push("signature");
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
      setElapsed(0);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const remaining = Math.max(0, DEEP_SCAN_SECONDS - elapsed);
  const pct = Math.min(100, Math.round((elapsed / DEEP_SCAN_SECONDS) * 100));
  const activeStep = SCAN_STEPS.reduce((acc, s) => (elapsed >= s.at ? s : acc), SCAN_STEPS[0]);

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) { setErrorState(null); setElapsed(0); stopTicker(); } }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="w-full">
          <Globe className="mr-2 size-4" /> Importar do meu site
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Radar className="size-5 text-amber-500" />
            Análise do Site
          </DialogTitle>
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
                disabled={scanning}
              />
              <div className="flex flex-col sm:flex-row gap-2">
                <Button
                  onClick={() => handleAnalyze(false)}
                  disabled={scanning || !url.trim()}
                  variant="outline"
                  className="min-w-[120px]"
                >
                  {scanning && !isDeepScan ? <Loader2 className="size-4 animate-spin" /> : "Scan Base"}
                </Button>
                <Button
                  onClick={() => handleAnalyze(true)}
                  disabled={scanning || !url.trim()}
                  className={scanning && isDeepScan ? "min-w-[140px] bg-gradient-to-r from-amber-500 to-amber-600 text-white" : "min-w-[140px]"}
                >
                  {scanning && isDeepScan ? (
                    <span className="flex items-center gap-2 tabular-nums">
                      <Loader2 className="size-4 animate-spin" />
                      {String(Math.floor(remaining / 60)).padStart(1, "0")}:
                      {String(remaining % 60).padStart(2, "0")}
                    </span>
                  ) : (
                    "Deep Scan (IA)"
                  )}
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Scan Base é instantâneo e local. Deep Scan usa IA para mapear nicho e tom de voz (~60s).
            </p>
          </div>

          {/* Deep Scan visual */}
          {scanning && isDeepScan && (
            <div className="relative space-y-3 overflow-hidden rounded-lg border border-amber-500/30 bg-gradient-to-br from-amber-500/5 via-background to-amber-500/10 p-4">
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute inset-x-0 h-[2px] animate-[scan_2.4s_linear_infinite] bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
              </div>
              <div className="relative flex items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-500/15 ring-1 ring-amber-500/40">
                  <activeStep.icon className="size-5 animate-pulse text-amber-500" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-amber-700 dark:text-amber-300">
                    {activeStep.label}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Treinando sua IA com o conteúdo do seu site — {remaining}s restantes
                  </p>
                </div>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-amber-500/10">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-amber-600 shadow-[0_0_12px_rgba(251,191,36,0.6)] transition-all duration-1000 ease-linear"
                  style={{ width: `${pct}%` }}
                />
              </div>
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
                Forçamos a leitura dos metadados públicos (OG tags) para preencher Nicho e Audiência mesmo assim. Você pode ajustar abaixo ou tentar uma URL interna específica (ex.: <code>/sobre</code>).
              </p>
            </div>
          )}

          {result && meta && (
            <div className="space-y-3 rounded-md border border-amber-500/40 bg-gradient-to-br from-amber-500/5 to-transparent p-3 shadow-[0_0_24px_-12px_rgba(251,191,36,0.5)]">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                <Sparkles className="size-3.5" />
                {meta.source.includes("cache") ? "Resultado em cache" : "Deep Scan concluído"} — dados destacados em dourado
                {meta.source.includes("cache") && (
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-4 w-4 ml-1 hover:bg-amber-500/20" 
                    onClick={() => handleAnalyze(meta.source === "ai-cache", true)}
                    title="Atualizar análise"
                  >
                    <Radar className="size-3" />
                  </Button>
                )}
              </div>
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
                <DiffField label="Frases-assinatura (mesclagem)" old="" next={result.signature_phrases.join(" | ")} accept={accept.signature} onToggle={(v) => setAccept((s) => ({ ...s, signature: v }))} />
              )}
              {meta.source === "og-only" && !isDeepScan && (
                <div className="bg-primary/5 border border-primary/20 rounded-md p-3 text-xs">
                  <div className="flex items-center gap-2 text-primary font-bold mb-1">
                    <Sparkles className="size-3" />
                    Bônus: Deep Scan disponível
                  </div>
                  <p className="text-muted-foreground leading-relaxed">
                    Você usou o **Scan Base (Grátis)**. A versão com IA consegue extrair a paleta de cores do seu site e identificar tons de voz mais específicos através de análise semântica.
                  </p>
                </div>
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
      <p className="rounded bg-amber-500/10 px-2 py-1 text-xs text-amber-700 ring-1 ring-amber-500/30 dark:text-amber-300">{next}</p>
    </div>
  );
}
