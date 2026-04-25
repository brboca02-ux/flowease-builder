import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Type, MousePointer2, Image as ImageIcon } from "lucide-react";

interface TemplateConfigEditorProps {
  config: {
    headline: string;
    subheadline?: string;
    cta: string;
  };
  onChange: (config: any) => void;
}

export function TemplateConfigEditor({ config, onChange }: TemplateConfigEditorProps) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4">
        <div className="space-y-2">
          <Label className="text-[10px] uppercase font-bold text-white/40 flex items-center gap-1.5">
            <Type className="size-3" /> Headline do Anúncio
          </Label>
          <Input 
            value={config.headline}
            onChange={(e) => onChange({ ...config, headline: e.target.value })}
            placeholder="Ex: Aprenda a automatizar seu Instagram"
            className="bg-white/5 border-white/10 text-sm focus:border-amber-500/50 transition-all h-10"
          />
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
