import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Layout, Smartphone, Layers, User, Tag, MessageSquare, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export interface CreativeTemplate {
  id: string;
  slug: string;
  name: string;
  description: string;
  format: string;
  layout_definition: any;
  thumbnail_url?: string;
}

interface CreativeTemplateLibraryProps {
  selectedId?: string;
  onSelect: (template: CreativeTemplate) => void;
}

export function CreativeTemplateLibrary({ selectedId, onSelect }: CreativeTemplateLibraryProps) {
  const [templates, setTemplates] = useState<CreativeTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadTemplates() {
      const { data, error } = await (supabase as any)
        .from("creative_templates")
        .select("*")
        .eq("is_active", true);
      
      if (!error && data) {
        setTemplates(data as CreativeTemplate[]);
      }
      setLoading(false);
    }
    loadTemplates();
  }, []);

  const icons: Record<string, any> = {
    "feed-classic": Layout,
    "story-offer": Smartphone,
    "social-proof": MessageSquare,
    "presenter": User,
    "offer": Tag,
    "carousel": Layers
  };

  if (loading) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-white/5 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      {templates.map((template) => {
        const Icon = icons[template.slug] || Layout;
        const active = selectedId === template.id;
        
        return (
          <button
            key={template.id}
            onClick={() => onSelect(template)}
            className={cn(
              "group relative flex flex-col items-start gap-2 p-3 rounded-xl border transition-all text-left overflow-hidden",
              active 
                ? "bg-amber-500/10 border-amber-500/50 ring-1 ring-amber-500/20" 
                : "bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20"
            )}
          >
            <div className={cn(
              "p-2 rounded-lg transition-colors",
              active ? "bg-amber-500 text-slate-950" : "bg-white/10 text-white/70 group-hover:text-white"
            )}>
              <Icon className="size-4" />
            </div>
            
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold truncate leading-tight">{template.name}</span>
                {active && <Check className="size-3 text-amber-500 shrink-0" />}
              </div>
              <p className="text-[10px] text-white/40 line-clamp-1">{template.description}</p>
            </div>

            <Badge variant="outline" className="absolute top-3 right-3 text-[8px] h-4 px-1 border-white/10 text-white/40 uppercase">
              {template.format}
            </Badge>

            {active && (
              <div className="absolute inset-0 bg-amber-500/5 pointer-events-none" />
            )}
          </button>
        );
      })}
    </div>
  );
}
