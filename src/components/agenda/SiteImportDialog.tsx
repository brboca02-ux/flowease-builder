import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Globe, Loader2, Check, AlertTriangle, ShieldAlert, Sparkles, Radar, ScanSearch, Fingerprint, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
 import { useAnalyzeSite, useUpsertContentProfile, useSiteScanCache, type AnalyzeSiteResult, type AnalyzeSiteMeta } from "@/lib/agenda-api";

 interface Props {
   current: {
     company_name?: string;
     niche: string;
     voice: string;
     audience: string;
     core_offer?: string;
     description?: string;
   };
   onApplied: (next: {
     company_name?: string;
     niche?: string;
     voice?: string;
     audience?: string;
     core_offer?: string;
     description?: string;
     signature?: string[];
     hashtags?: string[];
     brand_palette?: { primary: string; secondary: string; accent: string };
       appliedKeys: Array<"company_name" | "niche" | "voice" | "audience" | "signature" | "core_offer" | "description" | "palette" | "brand_palette">;
   }) => void;
 }

const DEEP_SCAN_SECONDS = 30;

type ScanStep = {
  at: number;
  icon: typeof Radar;
  label: string;
};

const SCAN_STEPS: ScanStep[] = [
   { at: 0,  icon: ShieldCheck, label: "Acessando metadados públicos e OG tags…" },
   { at: 8,  icon: ScanSearch,  label: "Lendo estrutura HTML e rotas internas…" },
   { at: 18, icon: Radar,       label: "Analisando contexto estratégico do nicho…" },
   { at: 26, icon: Sparkles,    label: "Finalizando perfil do seu negócio…" },
];

 const SIGNATURE_AUTHORITY_PHRASE = "Autoridade confirmada";

export function SiteImportDialog({ current, onApplied }: Props) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<AnalyzeSiteResult | null>(null);
  const [meta, setMeta] = useState<AnalyzeSiteMeta | null>(null);
  const [scanning, setScanning] = useState(false);
  const [isDeepScan, setIsDeepScan] = useState(false);
  const [elapsed, setElapsed] = useState(0); 
  const [errorState, setErrorState] = useState<{ message: string; firewall: boolean } | null>(null);
   const [importMode, setImportMode] = useState<"merge" | "overwrite" | "empty_only">("merge");
   const [accept, setAccept] = useState({ 
     company_name: true,
     niche: true, 
     voice: true, 
     audience: true, 
     core_offer: true,
     description: true,
     signature: true, 
     hashtags: true, 
     palette: true,
     services_list: true,
     suggested_cta: true,
     keywords: true
   });
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const analyze = useAnalyzeSite();
   const updateContent = useUpsertContentProfile();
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

    if (!force && cache.data) {
      const lastScan = new Date(cache.data.last_scan_at!).getTime();
      const now = new Date().getTime();
      const diffHours = (now - lastScan) / (1000 * 60 * 60);
      const diffDays = diffHours / 24;
      const hasAI = Object.keys(cache.data.scan_ai || {}).length > 0;
      if (!deep && diffHours < 24) return;
      if (deep && hasAI && diffDays < 7) return;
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
      const minDelay = deep ? new Promise<void>((res) => setTimeout(res, DEEP_SCAN_SECONDS * 1000)) : Promise.resolve();
      const [r] = await Promise.all([analyze.mutateAsync({ url: url.trim(), skip_ai: !deep, force_refresh: force }), minDelay]);

      const phrases = r.result.signature_phrases ? [...r.result.signature_phrases] : [];
      if (!phrases.some(p => p.toLowerCase().includes(SIGNATURE_AUTHORITY_PHRASE.toLowerCase()))) {
        phrases.push(SIGNATURE_AUTHORITY_PHRASE);
      }
      r.result.signature_phrases = phrases;

      setResult(r.result);
      setMeta(r.meta);
    } catch (e) {
      const err = e as Error & { firewall?: boolean };
      setErrorState({ message: err.message, firewall: !!err.firewall });
      toast.error("Falha na análise.");
    } finally {
      stopTicker();
      setScanning(false);
      setElapsed(deep ? DEEP_SCAN_SECONDS : 0);
    }
  }

   async function handleApply() {
     if (!result) return;
     const now = new Date().toISOString();
     
     // Helper para decidir se aplica o valor com base no modo
     const shouldApply = (currentVal: any, newVal: any, key: keyof typeof accept) => {
       if (!accept[key] || !newVal) return false;
       if (importMode === "overwrite") return true;
       if (importMode === "empty_only") return !currentVal;
       if (importMode === "merge") return true; // Merge no sentido de UI é aplicar o que foi selecionado
       return false;
     };

     const patch: Record<string, any> = { 
       site_url: url, 
       site_analyzed_at: now,
       site_import_status: 'completed'
     };

      const appliedKeys: Array<any> = [];
       const fieldMap: Record<string, string> = {
         company_name: 'company_name',
         niche: 'niche',
         voice: 'communication_tone',
         audience: 'target_audience',
         core_offer: 'core_offer',
         description: 'description',
         signature: 'signature_phrases',
         services_list: 'services_list',
         suggested_cta: 'suggested_cta',
         keywords: 'keywords',
         palette: 'brand_palette'
       };

     // Mapear campos simples
     Object.entries(fieldMap).forEach(([uiKey, dbKey]) => {
       const newVal = (result as any)[dbKey] || (result as any)[uiKey];
       const currentVal = (current as any)[uiKey];
       if (shouldApply(currentVal, newVal, uiKey as any)) {
         patch[dbKey] = newVal;
         appliedKeys.push(uiKey);
       }
     });

     if (accept.palette) {
       if (result.brand_palette) patch.brand_palette = result.brand_palette;
       if (result.instagram_safe_palette) patch.instagram_safe_palette = result.instagram_safe_palette;
     }

     // Atualizar histórico
     const historyItem = {
       url,
       timestamp: now,
       status: 'completed',
       mode: importMode,
       fields_updated: appliedKeys
     };

      const nextApplied: any = { appliedKeys };
      appliedKeys.forEach(k => {
         const dbKey = fieldMap[k];
         if (k === 'palette') {
           nextApplied.brand_palette = patch[dbKey];
         } else {
           nextApplied[k] = patch[dbKey];
         }
       });
      if (accept.hashtags) nextApplied.hashtags = result.suggested_hashtags;
      
      onApplied(nextApplied);
      toast.success("Resumo da importação pronto para revisão!");
      setOpen(false);
      setResult(null);
      setMeta(null);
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
                placeholder="https://exemplo.com.br"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={scanning}
              />
              <div className="flex flex-col sm:flex-row gap-2">
                <Button onClick={() => handleAnalyze(false)} disabled={scanning || !url.trim()} variant="outline" className="min-w-[120px]">
                  {scanning && !isDeepScan ? <Loader2 className="size-4 animate-spin" /> : "Scan Base"}
                </Button>
                <Button onClick={() => handleAnalyze(true)} disabled={scanning || !url.trim()} className={scanning && isDeepScan ? "min-w-[140px] bg-gradient-to-r from-amber-500 to-amber-600 text-white" : "min-w-[140px]"}>
                  {scanning && isDeepScan ? (
                    <span className="flex items-center gap-2 tabular-nums">
                      <Loader2 className="size-4 animate-spin" />
                      {String(Math.floor(remaining / 60)).padStart(1, "0")}:{String(remaining % 60).padStart(2, "0")}
                    </span>
                  ) : "Deep Scan (IA)"}
                </Button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Scan Base é rápido e local. Deep Scan usa IA (~30s).</p>
          </div>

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
                  <p className="text-sm font-medium text-amber-700 dark:text-amber-300">{activeStep.label}</p>
                  <p className="text-[11px] text-muted-foreground">Treinando sua IA — {remaining}s restantes</p>
                </div>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-full bg-amber-500/10">
                <div className="h-full bg-gradient-to-r from-amber-400 to-amber-600 transition-all duration-1000 ease-linear" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          {errorState && (
            <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
              <div className="flex items-center gap-2 font-medium text-amber-700 dark:text-amber-400">
                {errorState.firewall ? <ShieldAlert className="size-4" /> : <AlertTriangle className="size-4" />}
                {errorState.firewall ? "Site bloqueou o robô" : "Não foi possível ler todos os detalhes"}
              </div>
              <p className="text-xs text-muted-foreground">{errorState.message}</p>
            </div>
          )}

          {result && meta && (
            <div className="space-y-3 rounded-md border border-amber-500/40 bg-gradient-to-br from-amber-500/5 to-transparent p-3 shadow-[0_0_24px_-12px_rgba(251,191,36,0.5)]">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-700 dark:text-amber-400">
                <Sparkles className="size-3.5" />
                {meta.source.includes("cache") ? "Resultado em cache" : "Scan concluído"}
                {meta.source.includes("cache") && (
                  <Button variant="ghost" size="icon" className="h-4 w-4 ml-1 hover:bg-amber-500/20" onClick={() => handleAnalyze(meta.source === "ai-cache", true)}>
                    <Radar className="size-3" />
                  </Button>
                )}
              </div>
               <div className="rounded-lg border bg-muted/30 p-2 space-y-2">
                 <Label className="text-[10px] font-bold uppercase text-muted-foreground">Modo de Importação</Label>
                 <div className="flex gap-2">
                   {(["merge", "overwrite", "empty_only"] as const).map((mode) => (
                     <Button 
                       key={mode}
                       variant={importMode === mode ? "default" : "outline"}
                        size="sm"
                       onClick={() => setImportMode(mode)}
                       className="flex-1 text-[9px] uppercase font-bold h-7"
                     >
                       {mode === "merge" ? "Mesclar" : mode === "overwrite" ? "Substituir" : "Só Vazios"}
                     </Button>
                   ))}
                 </div>
               </div>

                <div className="max-h-[200px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                  <DiffField label="Empresa" old={current.company_name} next={result.company_name} accept={accept.company_name} onToggle={(v) => setAccept((s) => ({ ...s, company_name: v }))} />
                  <DiffField label="Nicho" old={current.niche} next={result.niche} accept={accept.niche} onToggle={(v) => setAccept((s) => ({ ...s, niche: v }))} />
                  <DiffField label="Tom de voz" old={current.voice} next={result.voice_tone} accept={accept.voice} onToggle={(v) => setAccept((s) => ({ ...s, voice: v }))} />
                  <DiffField label="Audiência" old={current.audience} next={result.target_audience} accept={accept.audience} onToggle={(v) => setAccept((s) => ({ ...s, audience: v }))} />
                  <DiffField label="Oferta Central" old={current.core_offer} next={result.core_offer} accept={accept.core_offer} onToggle={(v) => setAccept((s) => ({ ...s, core_offer: v }))} />
                  <DiffField label="Descrição" old={current.description} next={result.description} accept={accept.description} onToggle={(v) => setAccept((s) => ({ ...s, description: v }))} />
                  <DiffField label="Serviços" old={null} next={result.services_list?.join(", ")} accept={accept.services_list} onToggle={(v) => setAccept((s) => ({ ...s, services_list: v }))} />
                  <DiffField label="Sugestão CTA" old={null} next={result.suggested_cta} accept={accept.suggested_cta} onToggle={(v) => setAccept((s) => ({ ...s, suggested_cta: v }))} />
                </div>
               
               <Button onClick={handleApply} disabled={updateContent.isPending} className="w-full h-10 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold uppercase tracking-widest text-xs">
                 <Check className="mr-2 size-4" /> Finalizar e Aplicar
               </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

 function DiffField({ label, old, next, accept, onToggle }: { label: string; old: string | null | undefined; next: string | null | undefined; accept: boolean; onToggle: (v: boolean) => void }) {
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
