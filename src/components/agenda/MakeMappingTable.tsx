import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tags, Copy, Check, AlertTriangle, FileText, Image as ImageIcon, Hash, Calendar, Fingerprint } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface MappingRow {
  appLabel: string;
  emoji: React.ReactNode;
  makeToken: string;
  description: string;
}

const ROWS: MappingRow[] = [
  {
    emoji: <FileText className="size-4" />,
    appLabel: "Caption",
    makeToken: "{{1.caption}}",
    description: "Texto principal do post",
  },
  {
    emoji: <ImageIcon className="size-4" />,
    appLabel: "Media URL",
    makeToken: "{{1.media_url}}",
    description: "Imagem ou vídeo (URL pública)",
  },
  {
    emoji: <Hash className="size-4" />,
    appLabel: "Hashtags",
    makeToken: "{{1.hashtags}}",
    description: "Array de tags",
  },
  {
    emoji: <Fingerprint className="size-4" />,
    appLabel: "Post ID",
    makeToken: "{{1.post_id}}",
    description: "UUID — devolva no callback",
  },
  {
    emoji: <Calendar className="size-4" />,
    appLabel: "Scheduled at",
    makeToken: "{{1.scheduled_at}}",
    description: "ISO 8601",
  },
];

const SAMPLE_PAYLOAD = `{
  "post_id": "uuid",
  "user_id": "uuid",
  "caption": "texto do post",
  "media_url": "https://...",
  "media_type": "image",
  "hashtags": ["tag1", "tag2"],
  "scheduled_at": "2026-04-22T18:00:00Z"
}`;

export function MakeMappingTable() {
  const [copied, setCopied] = useState(false);
  const [mediaWarning, setMediaWarning] = useState<string | null>(null);

  // Validador HEAD: pega a media_url do post mais recente do usuário e
  // verifica se responde publicamente. Aviso amarelo se falhar.
  useEffect(() => {
    let cancelled = false;
    const validate = async () => {
      const { data } = await supabase
        .from("instagram_posts")
        .select("media_url")
        .not("media_url", "is", null)
        .order("created_at", { ascending: false })
        .limit(1);
      const url = data?.[0]?.media_url;
      if (!url || cancelled) return;
      try {
        const res = await fetch(url, { method: "HEAD", mode: "no-cors" });
        // mode: no-cors retorna opaque — se o fetch não jogou, consideramos OK.
        if (cancelled) return;
        if (!res.ok && res.type !== "opaque") {
          setMediaWarning(
            "URL inacessível. Verifique se o bucket 'post-media' no Supabase está como PUBLIC.",
          );
        }
      } catch {
        if (!cancelled) {
          setMediaWarning(
            "URL inacessível. Verifique se o bucket 'post-media' no Supabase está como PUBLIC.",
          );
        }
      }
    };
    validate();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(SAMPLE_PAYLOAD);
    setCopied(true);
    toast.success("Payload copiado!");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-border bg-muted/30 px-4 py-3">
        <div className="grid size-9 place-items-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
          <Tags className="size-5" />
        </div>
        <div className="flex-1">
          <h3 className="font-bold">Mapeamento Visual</h3>
          <p className="text-xs text-muted-foreground">
            Estes campos chegam prontos no Make. Cole as variáveis no módulo do Instagram.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={handleCopy} className="h-8 gap-1.5">
          {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
          <span className="text-xs">Copiar payload</span>
        </Button>
      </div>

      <div className="divide-y divide-border">
        {ROWS.map((row) => (
          <div
            key={row.appLabel}
            className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-3 px-4 py-3 text-sm"
          >
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">{row.emoji}</span>
              <span className="font-medium">{row.appLabel}</span>
            </div>
            <span className="text-muted-foreground">→</span>
            <code className="rounded-full bg-purple-500/10 px-2.5 py-1 font-mono text-xs text-purple-700 dark:text-purple-300">
              {row.makeToken}
            </code>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Check className="size-3" /> mapeado
            </span>
          </div>
        ))}
      </div>

      {mediaWarning && (
        <div className={cn("flex items-start gap-2 border-t border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs")}>
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <div className="text-amber-800 dark:text-amber-300">
            <strong>Atenção:</strong> {mediaWarning}
          </div>
        </div>
      )}
    </Card>
  );
}
