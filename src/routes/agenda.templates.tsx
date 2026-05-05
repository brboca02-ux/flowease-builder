import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  useTemplates,
  useCreateTemplate,
  useDeleteTemplate,
   CATEGORY_META,
   type PostType,
   type Post,
 } from "@/lib/agenda-api";
 import { useRevisaoHumanaStore } from "@/stores/revisaoHumanaStore";
 import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Trash2, Plus, FileText, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ModelosNavigation, type ModelosFilters } from "@/components/agenda/ModelosNavigation";
import { useContentProfile } from "@/lib/agenda-api";
import { buildGenerationContext } from "@/lib/generation-context";
import { generateDynamicTemplates, type DynamicTemplate } from "@/lib/dynamic-templates";

export const Route = createFileRoute("/agenda/templates")({
  head: () => ({ meta: [{ title: "Templates — Agenda Instagram" }] }),
  component: TemplatesPage,
});

 function TemplatesPage() {
   const store = useRevisaoHumanaStore();
   const navigate = Route.useNavigate();
 
   async function useTemplate(t: DynamicTemplate) {
     const toastId = toast.loading("Preparando rascunho a partir do modelo...");
     try {
       const result = await store.sendToReview({
         sourceId: `template-${t.id}-${Date.now()}`,
         title: t.name,
         copy: t.caption,
         category: "Template",
         format: t.post_type === 'feed' ? 'Instagram Feed' : (t.post_type === 'reels' ? 'Reels' : 'Stories'),
        prompt: `Gerar post a partir do modelo: ${t.name}`,
        templateId: t.id
       });
 
       if (result.ok) {
         toast.success(`"${t.name}" enviado ao Motor de Conteúdo!`, { id: toastId });
         navigate({ 
           to: "/agenda/acelera-ia" as any, 
           search: { tab: 'drafts', draftId: result.item.id } as any 
         });
       } else {
         throw new Error("Falha ao criar rascunho.");
       }
     } catch (e) {
       toast.error((e as Error).message, { id: toastId });
     }
   }
 
   return (
     <div className="h-full overflow-auto p-4">
       <Tabs defaultValue="profile" className="space-y-4">
        <TabsList>
           <TabsTrigger value="profile">
            <Sparkles className="mr-1 size-3.5" /> Modelos do seu perfil
          </TabsTrigger>
          <TabsTrigger value="custom">
            <FileText className="mr-1 size-3.5" /> Meus Templates
          </TabsTrigger>
        </TabsList>

          <TabsContent value="profile">
            <ProfileTemplatesGrid onUse={useTemplate} isLoading={store.isLoading} />
         </TabsContent>
 
         <TabsContent value="custom">
           <CustomTemplates onUse={useTemplate} />
         </TabsContent>
      </Tabs>
    </div>
  );
}

  function ProfileTemplatesGrid({ onUse, isLoading }: { onUse: (t: DynamicTemplate) => void; isLoading: boolean }) {
   const { data: profile } = useContentProfile();
  const [filters, setFilters] = useState<ModelosFilters>({ format: "all", category: "all" });

  const ctx = useMemo(() => buildGenerationContext(profile ?? null), [profile]);
  const templates = useMemo<DynamicTemplate[]>(
    () => generateDynamicTemplates(ctx),
    // fingerprint encapsula nicho/oferta/tom — invalida cache automaticamente
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx.fingerprint],
  );

  // Adapter: ModelosNavigation lê post_type e content_category de Post[].
  const postsLike = useMemo<Post[]>(
    () =>
      templates.map(
        (t) =>
          ({
            id: t.id,
            post_type: t.post_type,
            content_category: t.category,
          }) as unknown as Post,
      ),
    [templates],
  );

  const filtered = useMemo(
    () =>
      templates.filter((t) => {
        const fMatch = filters.format === "all" || t.post_type === filters.format;
        const cMatch = filters.category === "all" || t.category === filters.category;
        return fMatch && cMatch;
      }),
    [filters, templates],
  );


  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border bg-card p-3">
        <p className="text-sm font-medium">Modelos prontos do seu perfil</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {ctx.is_adapted
            ? `${templates.length} modelos personalizados para ${ctx.company_name} — nicho ${ctx.niche}, oferta ${ctx.core_offer}.`
            : `${templates.length} modelos genéricos. Confirme seu perfil para receber modelos sob medida do seu nicho.`}
        </p>
      </div>

      {/* Navegação hierárquica: Formato (N1) + Categoria (N2) */}
      <ModelosNavigation
        posts={postsLike}
        filters={filters}
        onFiltersChange={setFilters}
      />

      {filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 p-8 text-center">
          <p className="text-sm font-medium">Nenhum modelo com esses filtros</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFilters({ format: "all", category: "all" })}
          >
            Limpar filtros
          </Button>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((t) => (
              <ProfileTemplateCard key={t.id} template={t} onUse={() => onUse(t)} pending={isLoading} />
            ))}
        </div>
      )}
    </div>
  );
}

 function ProfileTemplateCard({ template: t, onUse, pending }: { template: DynamicTemplate; onUse: () => void; pending: boolean }) {
  const meta = CATEGORY_META[t.category];
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
            style={{ background: meta.color }}
          >
            {meta.emoji} {meta.label}
          </div>
          <h4 className="mt-2 text-sm font-bold">{t.name}</h4>
          <p className="text-xs text-muted-foreground">💡 {t.hook}</p>
        </div>
      </div>

      {/* Mini preview Instagram */}
      <div className="rounded-md border border-border bg-muted/30 p-2">
        <p className="line-clamp-6 whitespace-pre-line text-[11px] leading-relaxed text-foreground">
          {t.caption}
        </p>
      </div>

      <div className="flex flex-wrap gap-1">
        {t.hashtags.slice(0, 3).map((h) => (
          <span key={h} className="rounded bg-accent px-1.5 py-0.5 text-[10px] text-accent-foreground">
            {h}
          </span>
        ))}
        {t.hashtags.length > 3 && (
          <span className="text-[10px] text-muted-foreground">+{t.hashtags.length - 3}</span>
        )}
      </div>

      <div className="mt-auto flex gap-2">
        <Button size="sm" className="flex-1" onClick={onUse} disabled={pending}>
          <Wand2 className="mr-1 size-3.5" /> Usar este modelo
        </Button>
      </div>
    </Card>
  );
}


 function CustomTemplates({ onUse }: { onUse: (t: DynamicTemplate) => void }) {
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
    <div className="grid gap-4 md:grid-cols-[400px_1fr]">
      <Card className="p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          <Plus className="size-4" /> Novo template
        </h3>
        <form onSubmit={onCreate} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="t-name">Nome</Label>
            <Input id="t-name" value={name} onChange={(e) => setName(e.target.value)} placeholder='Ex.: "Educativo de Segunda"' required />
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
            <Textarea id="t-cap" rows={6} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="🎯 {tema}&#10;&#10;Você sabia que...&#10;&#10;Comente abaixo!" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="t-hash">Hashtags (separadas por espaço)</Label>
            <Input id="t-hash" value={hashtagsText} onChange={(e) => setHashtagsText(e.target.value)} placeholder="marketing automacao social" />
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
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase">{t.post_type}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-muted-foreground">
                      {t.caption_template || "(sem legenda)"}
                    </p>
                    {t.hashtags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {t.hashtags.slice(0, 8).map((h) => (
                          <span key={h} className="rounded bg-accent px-1.5 py-0.5 text-[10px]">{h}</span>
                        ))}
                      </div>
                    )}
                  </div>
                   <div className="flex gap-1">
                     <Button 
                       size="sm" 
                       variant="ghost" 
                       className="h-8 px-2 text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50"
                       onClick={() => {
                         void onUse({
                           id: t.id,
                           name: t.name,
                           caption: t.caption_template || "",
                           hashtags: t.hashtags,
                           post_type: t.post_type,
                           category: "educational", // Default para custom
                           kind: "legenda_pronta", // Default para custom
                           hook: "Modelo customizado"
                         } as DynamicTemplate);
                       }}
                     >
                       <Wand2 className="size-4" />
                     </Button>
                     <Button size="sm" variant="ghost" onClick={() => { if (confirm(`Excluir "${t.name}"?`)) void del.mutateAsync(t.id); }}>
                       <Trash2 className="size-4 text-destructive" />
                     </Button>
                   </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
