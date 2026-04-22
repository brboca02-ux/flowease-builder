import { useEffect, useState } from "react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useCreatePost,
  useUpdatePost,
  useDeletePost,
  useDuplicatePost,
  callServer,
  type Post,
  type PostType,
} from "@/lib/agenda-api";
import { MediaUploader } from "./MediaUploader";
import { HashtagsInput } from "./HashtagsInput";
import { StatusChip } from "./StatusChip";
import { SuggestionsCard } from "./SuggestionsCard";
import { StatusTimelineHorizontal } from "./StatusTimelineHorizontal";
import { supabase } from "@/integrations/supabase/client";
import { formatScheduledLocal, buildScheduledAt, DEFAULT_SLOTS } from "@/lib/timezone";
import {
  Sparkles,
  Save,
  Send,
  Trash2,
  Copy,
  Pencil,
  Eye,
  Image as ImageIcon,
  Video,
  Heart,
  MessageCircle,
  Bookmark,
} from "lucide-react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  post: Post | null;
  defaultScheduledAt?: string;
  defaultTimezone: string;
  onClose: () => void;
}

export function PostDetailPanel({ open, post, defaultScheduledAt, defaultTimezone, onClose }: Props) {
  const create = useCreatePost();
  const update = useUpdatePost();
  const del = useDeletePost();
  const dup = useDuplicatePost();

  const [editing, setEditing] = useState(false);
  const [postType, setPostType] = useState<PostType>("feed");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState<string[]>([]);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("08:00");
  const [aiTopic, setAiTopic] = useState("");
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (post) {
      setEditing(false);
      setPostType(post.post_type);
      setTitle(post.title ?? "");
      setCaption(post.caption);
      setHashtags(post.hashtags);
      setMediaUrl(post.media_url);
      setMediaType(post.media_type);
      if (post.scheduled_at) {
        const fmt = formatScheduledLocal(post.scheduled_at, defaultTimezone);
        const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: defaultTimezone }).format(
          new Date(post.scheduled_at),
        );
        setDate(ymd);
        setTime(fmt?.time ?? "08:00");
      }
    } else if (defaultScheduledAt) {
      setEditing(true);
      const fmt = formatScheduledLocal(defaultScheduledAt, defaultTimezone);
      const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: defaultTimezone }).format(
        new Date(defaultScheduledAt),
      );
      setDate(ymd);
      setTime(fmt?.time ?? "08:00");
      setTitle("");
      setCaption("");
      setHashtags([]);
      setMediaUrl(null);
      setMediaType(null);
      setPostType("feed");
    }
  }, [open, post, defaultScheduledAt, defaultTimezone]);

  function buildIso(): string | null {
    if (!date) return null;
    return buildScheduledAt(date, time, defaultTimezone);
  }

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
      toast.success("Conteúdo gerado");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  async function save(asStatus: "draft" | "scheduled") {
    const scheduled_at = buildIso();
    if (asStatus === "scheduled" && !scheduled_at) {
      toast.error("Defina data e hora.");
      return;
    }
    try {
      if (post) {
        await update.mutateAsync({
          id: post.id,
          patch: {
            title: title || null,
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
      } else {
        await create.mutateAsync({
          title: title || null,
          caption,
          hashtags,
          media_url: mediaUrl,
          media_type: mediaType,
          post_type: postType,
          scheduled_at,
          timezone: defaultTimezone,
          status: asStatus,
        });
      }
      toast.success(asStatus === "draft" ? "Rascunho salvo" : "Agendado");
      setEditing(false);
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function publishNow() {
    if (!post) {
      toast.error("Salve primeiro.");
      return;
    }
    if (!post.media_url) {
      toast.error("Adicione uma imagem antes de publicar.");
      return;
    }
    try {
      const fullCaption = [
        post.caption,
        (post.hashtags ?? [])
          .map((h) => (h.startsWith("#") ? h : `#${h}`))
          .join(" "),
      ]
        .filter(Boolean)
        .join("\n\n");
      const res = await fetch(
        "https://hook.us2.make.com/cl1oary3jxtvk55zx51pu9gg876jciz3",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            caption: fullCaption,
            image_url: post.media_url,
            scheduled_at: post.scheduled_at,
            post_id: post.id,
          }),
        },
      );
      if (!res.ok) throw new Error(`Webhook respondeu ${res.status}`);
      toast.success("Enviado para publicação");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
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
  }

  const fmt = date ? formatScheduledLocal(buildIso(), defaultTimezone) : null;
  const isView = !!post && !editing;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border bg-gradient-to-br from-primary/10 via-card to-card px-6 py-4">
          <div className="flex items-center gap-3">
            {post && <StatusChip status={post.status} size="md" />}
            <div>
              <h2 className="text-lg font-bold">
                {post ? "Detalhes do post" : "Novo post"}
              </h2>
              {fmt && (
                <p className="text-xs text-muted-foreground">
                  {fmt.full} · {fmt.tzLabel}
                </p>
              )}
            </div>
          </div>
          {post && !editing && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="size-4" /> Editar
            </Button>
          )}
          {editing && post && (
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
              <Eye className="size-4" /> Visualizar
            </Button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {isView && post ? (
            <ViewMode post={post} />
          ) : (
            <EditMode
              postType={postType}
              setPostType={setPostType}
              title={title}
              setTitle={setTitle}
              mediaUrl={mediaUrl}
              mediaType={mediaType}
              setMedia={(u, m) => {
                setMediaUrl(u);
                setMediaType(m);
              }}
              aiTopic={aiTopic}
              setAiTopic={setAiTopic}
              generating={generating}
              generateAI={generateAI}
              caption={caption}
              setCaption={setCaption}
              hashtags={hashtags}
              setHashtags={setHashtags}
              date={date}
              setDate={setDate}
              time={time}
              setTime={setTime}
              fmt={fmt}
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-6 py-3">
          {post && (
            <>
              <Button variant="outline" size="sm" onClick={handleDuplicate}>
                <Copy className="size-4" /> Duplicar
              </Button>
              <Button variant="outline" size="sm" onClick={handleDelete}>
                <Trash2 className="size-4 text-destructive" />
              </Button>
            </>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            {(editing || !post) && (
              <>
                <Button variant="outline" onClick={() => save("draft")}>
                  <Save className="size-4" /> Rascunho
                </Button>
                <Button onClick={() => save("scheduled")}>
                  <Save className="size-4" /> Agendar
                </Button>
              </>
            )}
            {post && !editing && (
              <Button onClick={publishNow}>
                <Send className="size-4" /> Publicar agora
              </Button>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ============== VIEW MODE ==============

function ViewMode({ post }: { post: Post }) {
  return (
    <div className="space-y-5">
      <InstagramPreview post={post} />

      {post.title && (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Título
          </h3>
          <p className="mt-1 text-base font-bold leading-tight">{post.title}</p>
        </div>
      )}

      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Legenda
        </h3>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
          {post.caption || <span className="italic text-muted-foreground">Sem legenda</span>}
        </p>
      </div>

      {post.hashtags.length > 0 && (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Hashtags
          </h3>
          <div className="mt-1 flex flex-wrap gap-1">
            {post.hashtags.map((h) => (
              <span
                key={h}
                className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
              >
                #{h.replace(/^#/, "")}
              </span>
            ))}
          </div>
        </div>
      )}

      <SuggestionsCard post={post} />

      <StatusTimelineHorizontal status={post.status} />

      {post.error_message && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-red-700">Erro</h4>
          <p className="mt-1 text-xs text-red-800">{post.error_message}</p>
        </div>
      )}

      {post.quality_score != null && (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4">
          <div className="grid size-14 place-items-center rounded-full bg-gradient-to-br from-primary to-primary/60 text-xl font-black text-primary-foreground">
            {post.quality_score}
          </div>
          <div>
            <h4 className="text-sm font-bold">Score de qualidade</h4>
            <p className="text-xs text-muted-foreground">
              Baseado em hook, CTA, hashtags e estrutura.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function InstagramPreview({ post }: { post: Post }) {
  const [signed, setSigned] = useState<string | null>(null);

  useEffect(() => {
    if (!post.media_url) {
      setSigned(null);
      return;
    }
    let active = true;
    void (async () => {
      const m = post.media_url!.match(/post-media\/(.+)$/);
      if (!m) {
        if (active) setSigned(post.media_url);
        return;
      }
      const { data } = await supabase.storage.from("post-media").createSignedUrl(m[1], 3600);
      if (active) setSigned(data?.signedUrl ?? null);
    })();
    return () => {
      active = false;
    };
  }, [post.media_url]);

  const isVideo = post.media_type?.startsWith("video/");

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <div className="size-8 rounded-full bg-gradient-to-br from-pink-500 via-orange-400 to-yellow-400" />
        <span className="text-sm font-semibold">seu_perfil</span>
        <span className="ml-auto text-xs text-muted-foreground uppercase">{post.post_type}</span>
      </div>
      <div className="aspect-square w-full bg-muted">
        {!post.media_url && (
          <div className="grid h-full place-items-center text-muted-foreground">
            <ImageIcon className="size-16 opacity-30" />
          </div>
        )}
        {post.media_url && !signed && <div className="h-full animate-pulse bg-muted" />}
        {signed && isVideo && (
          <div className="grid h-full place-items-center bg-black text-white">
            <Video className="size-16 opacity-60" />
          </div>
        )}
        {signed && !isVideo && (
          <img src={signed} alt="" className="size-full object-cover" />
        )}
      </div>
      <div className="space-y-2 p-3">
        <div className="flex items-center gap-3 text-foreground">
          <Heart className="size-6" />
          <MessageCircle className="size-6" />
          <Send className="size-6" />
          <Bookmark className="ml-auto size-6" />
        </div>
        <p className="line-clamp-2 text-sm">
          <span className="font-semibold">seu_perfil</span>{" "}
          {post.caption || <span className="italic text-muted-foreground">sem legenda</span>}
        </p>
      </div>
    </div>
  );
}

// ============== EDIT MODE ==============

interface EditProps {
  postType: PostType;
  setPostType: (v: PostType) => void;
  title: string;
  setTitle: (v: string) => void;
  mediaUrl: string | null;
  mediaType: string | null;
  setMedia: (url: string | null, type: string | null) => void;
  aiTopic: string;
  setAiTopic: (v: string) => void;
  generating: boolean;
  generateAI: () => void;
  caption: string;
  setCaption: (v: string) => void;
  hashtags: string[];
  setHashtags: (v: string[]) => void;
  date: string;
  setDate: (v: string) => void;
  time: string;
  setTime: (v: string) => void;
  fmt: ReturnType<typeof formatScheduledLocal>;
}

function EditMode(p: EditProps) {
  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-md border border-input p-1">
        {(["feed", "reels", "story"] as PostType[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => p.setPostType(t)}
            className={`flex-1 rounded px-3 py-1.5 text-xs font-medium uppercase ${
              p.postType === t ? "bg-primary text-primary-foreground" : "hover:bg-accent"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="title">Título (opcional)</Label>
        <Input
          id="title"
          value={p.title}
          onChange={(e) => p.setTitle(e.target.value)}
          placeholder="Tema curto do post..."
        />
      </div>

      <div className="space-y-1.5">
        <Label>Mídia</Label>
        <MediaUploader
          postType={p.postType}
          mediaUrl={p.mediaUrl}
          mediaType={p.mediaType}
          onChange={p.setMedia}
        />
      </div>

      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
        <Label className="text-xs font-bold">✨ Gerar com IA</Label>
        <div className="mt-1.5 flex gap-2">
          <Input
            value={p.aiTopic}
            onChange={(e) => p.setAiTopic(e.target.value)}
            placeholder="Sobre o que é o post?"
          />
          <Button onClick={p.generateAI} disabled={p.generating} size="sm">
            <Sparkles className="size-4" />
            {p.generating ? "..." : "Gerar"}
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="cap">Legenda</Label>
          <span className="text-xs text-muted-foreground">{p.caption.length}/2200</span>
        </div>
        <Textarea
          id="cap"
          rows={6}
          value={p.caption}
          onChange={(e) => p.setCaption(e.target.value)}
          maxLength={2200}
        />
      </div>

      <div className="space-y-1.5">
        <Label>Hashtags ({p.hashtags.length})</Label>
        <HashtagsInput value={p.hashtags} onChange={p.setHashtags} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="dt">Data</Label>
          <Input id="dt" type="date" value={p.date} onChange={(e) => p.setDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tm">Hora</Label>
          <select
            id="tm"
            value={p.time}
            onChange={(e) => p.setTime(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            {DEFAULT_SLOTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {p.fmt && (
        <p className="text-xs text-muted-foreground">
          Publicação: <strong>{p.fmt.full}</strong> · {p.fmt.tzLabel}
        </p>
      )}
    </div>
  );
}
