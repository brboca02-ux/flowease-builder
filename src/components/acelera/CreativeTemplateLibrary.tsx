import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Layout, Smartphone, Layers, User, Tag, MessageSquare, Check, Twitter } from "lucide-react";
import { TwitterPostPreview } from "./TwitterPostPreview";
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
    "carousel": Layers,
    "tweet": Twitter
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
        
        if (template.format === "Tweet Style") {
          const content = `${template.layout_definition?.hook}\n\n${template.layout_definition?.body}`;
          return (
            <div key={template.id} className="col-span-2 md:col-span-3">
              <button
                onClick={() => onSelect(template)}
                className={cn(
                  "group relative w-full rounded-xl border transition-all text-left overflow-hidden",
                  active 
                    ? "border-amber-500 ring-2 ring-amber-500/20" 
                    : "border-white/10 hover:border-white/20"
                )}
              >
                <TwitterPostPreview 
                  name="Acelera IA" 
                  handle="@acelera_ia" 
                  content={content}
                  className="border-0 shadow-none bg-transparent"
                />
                <div className="absolute top-3 right-3 flex gap-1.5">
                  <Badge className="bg-sky-500 text-[8px] h-4 px-1">TWEET NATIVE</Badge>
                  {active && <Check className="size-3 text-amber-500" />}
                </div>
                {active && <div className="absolute inset-0 bg-amber-500/5 pointer-events-none" />}
              </button>
            </div>
          );
        }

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
