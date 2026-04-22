import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useEffect, useState } from "react";
import {
  useCreatePost,
  useUpdatePost,
  useDeletePost,
  useDuplicatePost,
  type Post,
  type PostType,
} from "@/lib/agenda-api";
import { supabase } from "@/integrations/supabase/client";
import { MediaUploader } from "./MediaUploader";
import { HashtagsInput } from "./HashtagsInput";
import { QualityScoreV3 } from "./QualityScoreV3";
import { PostHistory } from "./PostHistory";
import { formatScheduledLocal, buildScheduledAt, DEFAULT_SLOTS } from "@/lib/timezone";
import { Sparkles, Save, Send, Trash2, Copy } from "lucide-react";
import { toast } from "sonner";

interface PrefillData {
  topic: string;
  postType: PostType;
  hook: string;
  trendId?: string;
}

interface Props {
  open: boolean;
  post: Post | null;
  defaultScheduledAt?: string;
  defaultTimezone: string;
  prefill?: PrefillData;
  onClose: (savedPostId?: string) => void;
}

export function PostEditorPanel({ open, post, defaultScheduledAt, defaultTimezone, prefill, onClose }: Props) {
  const create = useCreatePost();
  const update = useUpdatePost();
  const del = useDeletePost();
  const dup = useDuplicatePost();

  const [postType, setPostType] = useState<PostType>("feed");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("08:00");
  const [generating, setGenerating] = useState(false);
  const [aiTopic, setAiTopic] = useState("");

  useEffect(() => {
    if (post) {
      setPostType(post.post_type);
      setCaption(post.caption);
      setHashtags(post.hashtags);
      setMediaUrl(post.media_url);
      setMediaType(post.media_type);
      if (post.scheduled_at) {
        const fmt = formatScheduledLocal(post.scheduled_at, defaultTimezone);
        const d = new Date(post.scheduled_at);
        const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: defaultTimezone }).format(d);
        setDate(ymd);
        setTime(fmt?.time ?? "08:00");
      }
    } else if (defaultScheduledAt) {
      const fmt = formatScheduledLocal(defaultScheduledAt, defaultTimezone);
      const d = new Date(defaultScheduledAt);
      const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: defaultTimezone }).format(d);
      setDate(ymd);
      setTime(fmt?.time ?? "08:00");
      setCaption("");
      setHashtags([]);
      setMediaUrl(null);
      setMediaType(null);
      setPostType(prefill?.postType ?? "feed");
    } else if (!post) {
      // Modo "novo post" sem data padrão — limpa campos exceto prefill.
      setCaption("");
      setHashtags([]);
      setMediaUrl(null);
      setMediaType(null);
      setPostType(prefill?.postType ?? "feed");
    }
    if (prefill && !post) {
      setAiTopic(prefill.topic);
      setPostType(prefill.postType);
    } else if (!post) {
      setAiTopic("");
    }
  }, [post, defaultScheduledAt, defaultTimezone, prefill]);

  async function generateAI() {
    if (!aiTopic.trim()) {
      toast.error("Diga sobre o que é o post.");
      return;
    }
    setGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke(
        "generate-post-ai",
        { body: { topic: aiTopic, postType } },
      );
      if (error) throw new Error(error.message ?? "Falha ao gerar");
      const payload = data as {
        ok?: boolean;
        caption?: string;
        hashtags?: string[];
        error?: string;
      };
      if (!payload?.ok || !payload.caption) {
        throw new Error(payload?.error ?? "Falha ao gerar");
      }
      setCaption(payload.caption);
      setHashtags(payload.hashtags ?? []);
      toast.success("Conteúdo gerado com IA");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  function buildScheduledIso(): string | null {
    if (!date) return null;
    return buildScheduledAt(date, time, defaultTimezone);
  }

  async function save(asStatus: "draft" | "scheduled") {
    const scheduled_at = buildScheduledIso();
    if (asStatus === "scheduled" && !scheduled_at) {
      toast.error("Defina data e hora.");
      return;
    }
    try {
      let savedId: string | undefined;
      if (post) {
        await update.mutateAsync({
          id: post.id,
          patch: {
            caption,
            hashtags,
            media_url: mediaUrl,
            media_type: mediaType,
            post_type: postType,
            scheduled_at,
            timezone: defaultTimezone,
            status: asStatus,
          },
        });
        savedId = post.id;
      } else {
        const created = await create.mutateAsync({
          caption,
          hashtags,
          media_url: mediaUrl,
          media_type: mediaType,
          post_type: postType,
          scheduled_at,
          timezone: defaultTimezone,
          status: asStatus,
        });
        savedId = (created as { id?: string } | undefined)?.id;
      }
      toast.success(asStatus === "draft" ? "Rascunho salvo" : "Post agendado");
      onClose(savedId);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const [publishing, setPublishing] = useState(false);

  async function publishNow() {
    if (!post) {
      toast.error("Salve primeiro como rascunho.");
      return;
    }
    if (!mediaUrl) {
      toast.error("Adicione uma imagem antes de publicar.");
      return;
    }
    setPublishing(true);
    try {
      const fullCaption = [caption, hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")]
        .filter(Boolean)
        .join("\n\n");
      const res = await fetch("https://hook.us2.make.com/cl1oary3jxtvk55zx51pu9gg876jciz3", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption: fullCaption,
          image_url: mediaUrl,
          scheduled_at: buildScheduledIso(),
          post_id: post.id,
        }),
      });
      if (!res.ok) {
        throw new Error(`Webhook respondeu ${res.status}`);
      }
      toast.success("Enviado para publicação");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete() {
    if (!post || !confirm("Excluir este post?")) return;
    await del.mutateAsync(post.id);
    toast.success("Excluído");
    onClose();
  }

  async function handleDuplicate() {
    if (!post) return;
    await dup.mutateAsync({ source: post });
    toast.success("Duplicado como rascunho");
    onClose();
  }

  const fmt = date ? formatScheduledLocal(buildScheduledIso(), defaultTimezone) : null;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{post ? "Editar post" : "Novo post"}</SheetTitle>
        </SheetHeader>

        <div className="mt-6 space-y-4">
          {/* Tipo */}
          <div className="flex gap-1 rounded-md border border-input p-1">
            {(["feed", "reels", "story"] as PostType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPostType(t)}
                className={`flex-1 rounded px-3 py-1.5 text-xs font-medium uppercase ${
                  postType === t ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Mídia */}
          <div className="space-y-1.5">
            <Label>Mídia</Label>
            <MediaUploader
              postType={postType}
              mediaUrl={mediaUrl}
              mediaType={mediaType}
              onChange={(url, mime) => {
                setMediaUrl(url);
                setMediaType(mime);
              }}
            />
          </div>

          {/* IA */}
          <div className="rounded-md border border-primary/20 bg-primary/5 p-3">
            <Label className="text-xs">✨ Gerar com IA</Label>
            {prefill?.hook && !post && (
              <p className="mt-1 rounded border-l-2 border-primary/60 bg-background/60 px-2 py-1 text-[11px] italic text-foreground/80">
                💡 Gancho sugerido: {prefill.hook}
              </p>
            )}
            <div className="mt-1.5 flex gap-2">
              <Input
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                placeholder="Sobre o que é o post?"
              />
              <Button onClick={generateAI} disabled={generating} size="sm">
                <Sparkles className="size-4" />
                {generating ? "Gerando..." : "Gerar"}
              </Button>
            </div>
          </div>

          {/* Legenda */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="cap">Legenda</Label>
              <span className="text-xs text-muted-foreground">{caption.length}/2200</span>
            </div>
            <Textarea
              id="cap"
              rows={8}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={2200}
            />
          </div>

          {/* Hashtags */}
          <div className="space-y-1.5">
            <Label>Hashtags ({hashtags.length})</Label>
            <HashtagsInput value={hashtags} onChange={setHashtags} />
          </div>

          {/* Score */}
          <QualityScoreV3 caption={caption} hashtags={hashtags} />

          {/* Agendamento */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="dt">Data</Label>
              <Input id="dt" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tm">Hora</Label>
              <select
                id="tm"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                {DEFAULT_SLOTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
                <option value="custom">Outro...</option>
              </select>
            </div>
          </div>
          {fmt && (
            <p className="text-xs text-muted-foreground">
              Publicação: <strong>{fmt.full}</strong> · {fmt.tzLabel}
            </p>
          )}

          {/* Histórico */}
          {post && <PostHistory postId={post.id} />}

          {/* Footer */}
          <div className="sticky bottom-0 -mx-6 flex flex-wrap gap-2 border-t border-border bg-background px-6 py-3">
            {post && (
              <>
                <Button type="button" variant="outline" size="sm" onClick={handleDuplicate}>
                  <Copy className="size-4" /> Duplicar
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleDelete}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </>
            )}
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" onClick={() => save("draft")}>
                <Save className="size-4" /> Rascunho
              </Button>
              <Button type="button" onClick={() => save("scheduled")}>
                <Save className="size-4" /> Agendar
              </Button>
              {post && (
                <Button type="button" variant="default" onClick={publishNow} disabled={publishing}>
                  <Send className="size-4" /> {publishing ? "Enviando..." : "Publicar agora"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
