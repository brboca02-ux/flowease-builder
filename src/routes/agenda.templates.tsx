import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTemplates, useCreateTemplate, useDeleteTemplate } from "@/lib/agenda-api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Trash2, Plus, FileText } from "lucide-react";
import { toast } from "sonner";
import type { PostType } from "@/lib/agenda-api";

export const Route = createFileRoute("/agenda/templates")({
  head: () => ({
    meta: [{ title: "Templates — Agenda Instagram" }],
  }),
  component: TemplatesPage,
});

function TemplatesPage() {
  const { data: templates = [] } = useTemplates();
  const create = useCreateTemplate();
  const del = useDeleteTemplate();

  const [name, setName] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtagsText, setHashtagsText] = useState("");
  const [postType, setPostType] = useState<PostType>("feed");

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await create.mutateAsync({
        name: name.trim(),
        caption_template: caption,
        hashtags: hashtagsText
          .split(/\s+/)
          .map((t) => t.trim())
          .filter(Boolean)
          .map((t) => (t.startsWith("#") ? t : `#${t}`)),
        post_type: postType,
      });
      setName("");
      setCaption("");
      setHashtagsText("");
      toast.success("Template salvo");
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="grid h-full grid-cols-1 gap-4 overflow-auto p-4 md:grid-cols-[400px_1fr]">
      <Card className="p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <Plus className="size-4" /> Novo template
        </h3>
        <form onSubmit={onCreate} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="t-name">Nome</Label>
            <Input
              id="t-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='Ex.: "Educativo de Segunda"'
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-type">Tipo</Label>
            <select
              id="t-type"
              value={postType}
              onChange={(e) => setPostType(e.target.value as PostType)}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            >
              <option value="feed">Feed</option>
              <option value="reels">Reels</option>
              <option value="story">Stories</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-cap">Legenda (use {"{tema}"} ou {"{data}"})</Label>
            <Textarea
              id="t-cap"
              rows={6}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="🎯 {tema}\n\nVocê sabia que...\n\nComente abaixo!"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-hash">Hashtags (separadas por espaço)</Label>
            <Input
              id="t-hash"
              value={hashtagsText}
              onChange={(e) => setHashtagsText(e.target.value)}
              placeholder="marketing automacao social"
            />
          </div>
          <Button type="submit" className="w-full" disabled={create.isPending}>
            {create.isPending ? "Salvando..." : "Salvar template"}
          </Button>
        </form>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <FileText className="size-4" /> Meus templates ({templates.length})
        </h3>
        {templates.length === 0 ? (
          <div className="grid place-items-center py-12 text-sm text-muted-foreground">
            Nenhum template ainda. Crie um ao lado.
          </div>
        ) : (
          <ul className="space-y-2">
            {templates.map((t) => (
              <li key={t.id} className="rounded-md border border-border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{t.name}</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase">
                        {t.post_type}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-muted-foreground">
                      {t.caption_template || "(sem legenda)"}
                    </p>
                    {t.hashtags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {t.hashtags.slice(0, 8).map((h) => (
                          <span key={h} className="rounded bg-accent px-1.5 py-0.5 text-[10px]">
                            {h}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (confirm(`Excluir "${t.name}"?`)) void del.mutateAsync(t.id);
                    }}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
