import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Type, MousePointer2, Image as ImageIcon, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGenerationContext } from "@/lib/agenda-api";
import { toast } from "sonner";

interface TemplateConfigEditorProps {
  config: {
    headline: string;
    subheadline?: string;
    cta: string;
  };
  onChange: (config: any) => void;
}

export function TemplateConfigEditor({ config, onChange, pain, offer }: TemplateConfigEditorProps & { pain?: string; offer?: string }) {
  const ctx = useGenerationContext();

  const generateHeadline = () => {
    const p = pain || ctx.niche || "seu problema";
    const o = offer || ctx.core_offer || "sua solução";
    const headlines = [
      `Como resolver ${p} com ${o}`,
      `O segredo para vencer ${p}`,
      `${o}: A solução definitiva para ${p}`,
      `Pare de sofrer com ${p} hoje`,
      `Transforme seu resultado em ${ctx.niche}`
    ];
    const random = headlines[Math.floor(Math.random() * headlines.length)];
    onChange({ ...config, headline: random });
    toast.success("Headline sugerida com base no seu posicionamento!");
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-[10px] uppercase font-bold text-white/40 flex items-center gap-1.5">
              <Type className="size-3" /> Headline do Anúncio
            </Label>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={generateHeadline}
              className="h-6 px-2 text-[9px] text-amber-400 hover:text-amber-300 hover:bg-amber-400/10 gap-1"
            >
              <Sparkles className="size-2.5" /> Sugerir IA
            </Button>
          </div>
          <div className="relative">
            <Input 
              value={config.headline}
              onChange={(e) => onChange({ ...config, headline: e.target.value })}
              placeholder="Ex: Aprenda a automatizar seu Instagram"
              className="bg-white/5 border-white/10 text-sm focus:border-amber-500/50 transition-all h-10 pr-10"
            />
            {config.headline.length > 0 && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-white/20 font-mono">
                {config.headline.length}/60
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-[10px] uppercase font-bold text-white/40 flex items-center gap-1.5">
            <MousePointer2 className="size-3" /> Texto do Botão (CTA)
          </Label>
          <Input 
            value={config.cta}
            onChange={(e) => onChange({ ...config, cta: e.target.value })}
            placeholder="Ex: Saiba Mais"
            className="bg-white/5 border-white/10 text-sm focus:border-amber-500/50 transition-all h-10"
          />
        </div>
      </div>

      <div className="p-3 rounded-lg border border-dashed border-white/10 bg-white/5">
        <div className="flex items-center gap-2 mb-2">
          <ImageIcon className="size-3 text-amber-500" />
          <span className="text-[10px] font-bold uppercase text-white/60">Zonas Geradas por IA</span>
        </div>
        <p className="text-[10px] text-white/40 leading-relaxed">
          A inteligência artificial irá focar na criação do <strong>fundo</strong> e <strong>elementos visuais</strong>. 
          Textos e logotipos serão aplicados com nitidez vetorial sobre o resultado.
        </p>
      </div>
    </div>
  );
}
