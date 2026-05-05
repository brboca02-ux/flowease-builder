import { useEffect, useState } from "react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  useCreatePost,
  useUpdatePost,
  useDeletePost,
  useDuplicatePost,
  generatePostAI,
  type Post,
  type PostType,
  type GeneratePostAIResponse,
} from "@/lib/agenda-api";
import { MediaUploader } from "./MediaUploader";
import { HashtagsInput } from "./HashtagsInput";
import { StatusChip } from "./StatusChip";
import { SuggestionsCard } from "./SuggestionsCard";
import { StatusTimelineHorizontal } from "./StatusTimelineHorizontal";
import { supabase } from "@/integrations/supabase/client";
import {
  formatScheduledLocal,
  buildScheduledAt,
  DEFAULT_SLOTS,
} from "@/lib/timezone";
import {
  Sparkles,
  Save,
  Send,
  Trash2,
  Copy,
  Check,
  Pencil,
  Eye,
  Image as ImageIcon,
  Video,
  Heart,
  MessageCircle,
  Bookmark,
  Frame,
  Clapperboard,
  Smartphone,
  AlertTriangle,
  RotateCw,
  Link2,
   Flame,
   Lock,
 } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { toast } from "sonner";

interface Props {
  open: boolean;
  post: Post | null;
  defaultScheduledAt?: string;
  defaultTimezone: string;
  onClose: () => void;
}

type GenState = "idle" | "thinking" | "writing" | "imaging" | "done" | "error";

export function PostDetailPanel({
  open,
  post,
  defaultScheduledAt,
  defaultTimezone,
  onClose,
}: Props) {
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

  // AI generation state
  const [genState, setGenState] = useState<GenState>("idle");
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [aiResult, setAiResult] = useState<GeneratePostAIResponse | null>(null);
  const [imageRetryAvailable, setImageRetryAvailable] = useState(false);

  // Progress ticker
  useEffect(() => {
    if (genState === "idle" || genState === "done" || genState === "error") {
      return;
    }
    const start = Date.now();
    const t = setInterval(() => {
      setElapsed((Date.now() - start) / 1000);
    }, 100);
    return () => clearInterval(t);
  }, [genState]);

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
        const ymd = new Intl.DateTimeFormat("en-CA", {
          timeZone: defaultTimezone,
        }).format(new Date(post.scheduled_at));
        setDate(ymd);
        setTime(fmt?.time ?? "08:00");
      }
    } else if (defaultScheduledAt) {
      setEditing(true);
      const fmt = formatScheduledLocal(defaultScheduledAt, defaultTimezone);
      const ymd = new Intl.DateTimeFormat("en-CA", {
        timeZone: defaultTimezone,
      }).format(new Date(defaultScheduledAt));
      setDate(ymd);
      setTime(fmt?.time ?? "08:00");
      setTitle("");
      setCaption("");
      setHashtags([]);
      setMediaUrl(null);
      setMediaType(null);
      setPostType("feed");
    }
    // reset AI panels when opening
    setAiResult(null);
    setImageRetryAvailable(false);
    setGenState("idle");
    setProgress(0);
    setElapsed(0);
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
    setGenState("thinking");
    setProgress(10);
    setProgressLabel("Pensando no roteiro…");
    setAiResult(null);
    setImageRetryAvailable(false);

    // animate progress to 40 while text is being generated
    const t1 = setTimeout(() => {
      setGenState("writing");
      setProgress(40);
      setProgressLabel("Escrevendo legenda…");
    }, 600);
    const t2 = setTimeout(() => {
      setGenState("imaging");
      setProgress(70);
      setProgressLabel("Criando imagem…");
    }, 2400);

    try {
      const result = await generatePostAI({ topic: aiTopic, postType });
      clearTimeout(t1);
      clearTimeout(t2);
      if (!result.ok) {
        setGenState("error");
        setProgress(0);
        toast.error(result.error);
        return;
      }
      setAiResult(result);
      setCaption(result.caption);
      setHashtags(result.hashtags);

      if (result.image && result.image.ok) {
        setMediaUrl(result.image.storage_path);
        setMediaType(result.image.mime);
        toast.success(
          result.image.cached ? "Conteúdo gerado (imagem do cache)" : "Conteúdo + imagem prontos",
        );
      } else if (result.image && !result.image.ok) {
        setImageRetryAvailable(true);
        toast.warning(`Legenda pronta — imagem falhou: ${result.image.error}`);
      } else {
        toast.success("Legenda pronta");
      }
      setProgress(100);
      setProgressLabel("Pronto");
      setGenState("done");
    } catch (e) {
      clearTimeout(t1);
      clearTimeout(t2);
      setGenState("error");
      setProgress(0);
      toast.error((e as Error).message);
    }
  }

  async function retryImage() {
    setImageRetryAvailable(false);
    setGenState("imaging");
    setProgress(70);
    setProgressLabel("Tentando imagem novamente…");
    const result = await generatePostAI({
      topic: aiTopic || title || "post",
      postType,
      only: "image",
    });
    if (result.ok && result.image && result.image.ok) {
      setMediaUrl(result.image.storage_path);
      setMediaType(result.image.mime);
      toast.success("Imagem gerada");
      setProgress(100);
      setGenState("done");
    } else {
      const err =
        result.ok && result.image && !result.image.ok
          ? result.image.error
          : !result.ok
            ? result.error
            : "Falha desconhecida";
      toast.error(err);
      setImageRetryAvailable(true);
      setGenState("error");
    }
  }

  // Validation: reels needs visual content
  const validationError = (() => {
    if (postType === "reels" && !mediaUrl) {
      return "Falta o conteúdo visual para este Reels.";
    }
    if (postType === "feed" && !mediaUrl) {
      return "Adicione uma imagem para o Feed.";
    }
    return null;
  })();

  async function save(asStatus: "draft" | "scheduled") {
    const scheduled_at = buildIso();
    if (asStatus === "scheduled" && !scheduled_at) {
      toast.error("Defina data e hora.");
      return;
    }
    if (asStatus === "scheduled" && validationError) {
      toast.error(validationError);
      return;
    }

    // 🔒 TRAVA DE CONFLITO: impede dois posts no mesmo minuto
    if (asStatus === "scheduled" && scheduled_at) {
      const target = new Date(scheduled_at);
      const minStart = new Date(target);
      minStart.setSeconds(0, 0);
      const minEnd = new Date(minStart.getTime() + 60_000);
      const { data: clashes, error: clashErr } = await supabase
        .from("instagram_posts")
        .select("id, title, caption")
        .gte("scheduled_at", minStart.toISOString())
        .lt("scheduled_at", minEnd.toISOString())
        .in("status", [
          "scheduled",
          "in_transit",
          "publishing",
          "sent_to_buffer",
          "awaiting_confirmation",
        ]);
      if (clashErr) {
        toast.error("Falha ao verificar conflito de horário", {
          description: clashErr.message,
        });
        return;
      }
      const otherPost = (clashes ?? []).find((c) => c.id !== post?.id);
      if (otherPost) {
        const hm = `${String(target.getHours()).padStart(2, "0")}:${String(
          target.getMinutes(),
        ).padStart(2, "0")}`;
        toast.error(`Conflito: já existe post agendado para ${time}`, {
          description: `"${otherPost.title || otherPost.caption.slice(0, 40) || "Sem título"}" ocupa o minuto ${hm}. Escolha outro horário.`,
        });
        return;
      }
    }

    try {
      const metaObj: Record<string, string | number | string[]> = {};
      if (aiResult) {
        metaObj.viral_score = aiResult.viral_score;
        metaObj.next_post_suggestion = aiResult.next_post_suggestion;
        if (postType === "reels") {
          metaObj.avatar_script = aiResult.avatar_script;
          metaObj.screen_captions = aiResult.screen_captions;
          metaObj.retention_hook = aiResult.retention_hook;
        }
      }
      // Cast to satisfy Supabase Json type
      const hasMeta = Object.keys(metaObj).length > 0;
      const payload = {
        title: title || null,
        caption,
        hashtags,
        media_url: mediaUrl,
        media_type: mediaType,
        post_type: postType,
        scheduled_at,
        timezone: defaultTimezone,
        status: asStatus,
        ...(hasMeta ? { generation_metadata: metaObj as never } : {}),
      };
      if (post) {
        await update.mutateAsync({ id: post.id, patch: payload });
      } else {
        await create.mutateAsync(payload);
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
              genState={genState}
              progress={progress}
              progressLabel={progressLabel}
              elapsed={elapsed}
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
              aiResult={aiResult}
              imageRetryAvailable={imageRetryAvailable}
              retryImage={retryImage}
              validationError={validationError}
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
                 <AccessControl mode="disable">
                   <Button variant="outline" onClick={() => save("draft")}>
                     <Save className="size-4" /> Rascunho
                   </Button>
                 </AccessControl>
                 
                 <AccessControl mode="disable">
                   <Button
                     onClick={() => save("scheduled")}
                     disabled={!!validationError}
                     title={validationError ?? undefined}
                   >
                     <Save className="size-4" /> Agendar
                   </Button>
                 </AccessControl>
               </>
             )}
             {post && !editing && (
               <AccessControl mode="disable">
                 <Button onClick={publishNow}>
                   <Send className="size-4" /> Publicar agora
                 </Button>
               </AccessControl>
             )}
           </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ============== VIEW MODE ==============

function ViewMode({ post }: { post: Post }) {
  const update = useUpdatePost();
  const meta = (post.generation_metadata ?? {}) as Record<string, unknown>;
  const viralScore =
    typeof meta.viral_score === "number" ? meta.viral_score : null;
  const avatarScript =
    typeof meta.avatar_script === "string" ? meta.avatar_script : "";
  const screenCaptions = Array.isArray(meta.screen_captions)
    ? (meta.screen_captions as string[])
    : [];
  const retentionHook =
    typeof meta.retention_hook === "string" ? meta.retention_hook : "";
  const nextSuggestion =
    typeof meta.next_post_suggestion === "string"
      ? meta.next_post_suggestion
      : "";

  return (
    <div className="space-y-5">
      <InstagramPreview post={post} aspect={post.post_type === "feed" ? "1:1" : "9:16"} />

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
          {post.caption || (
            <span className="italic text-muted-foreground">Sem legenda</span>
          )}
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

      {post.post_type === "reels" && (avatarScript || screenCaptions.length > 0) && (
        <HeyGenCards
          avatarScript={avatarScript}
          screenCaptions={screenCaptions}
          retentionHook={retentionHook}
        />
      )}

      {viralScore !== null && <ViralScoreCard score={viralScore} />}

      {nextSuggestion && (
        <div className="rounded-xl border border-violet-300 bg-violet-50 p-4 dark:border-violet-700 dark:bg-violet-950/40">
          <div className="flex items-center gap-2">
            <Link2 className="size-4 text-violet-600" />
            <h4 className="text-sm font-bold text-violet-900 dark:text-violet-100">
              Continue a jornada amanhã
            </h4>
          </div>
          <p className="mt-1 text-xs text-violet-800 dark:text-violet-200">
            {nextSuggestion}
          </p>
        </div>
      )}

      <SuggestionsCard post={post} />
      <StatusTimelineHorizontal status={post.status} />

      {post.error_message && (() => {
        const isWebhookGone =
          /410|WEBHOOK_GONE|WEBHOOK_NOT_CONFIGURED|WEBHOOK_NOT_FOUND/i.test(post.error_message);
        return (
          <div
            className={
              isWebhookGone
                ? "rounded-xl border border-red-300 bg-gradient-to-br from-red-50 to-amber-50 p-4 dark:border-red-800/60 dark:from-red-950/40 dark:to-amber-950/30"
                : "rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900/50 dark:bg-red-950/30"
            }
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />
              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-300">
                  {isWebhookGone ? "Webhook do Make.com expirou (410)" : "Erro"}
                </h4>
                <p className="mt-1 text-xs text-red-800 dark:text-red-200/90">
                  {isWebhookGone
                    ? "Cole a nova URL do webhook em Setup Make e tente publicar de novo."
                    : post.error_message}
                </p>
                {isWebhookGone && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      to="/agenda/ops"
                      search={{ tab: "make" }}
                      className="inline-flex items-center gap-1 rounded-md bg-[#C9A84C] px-2.5 py-1 text-[11px] font-bold text-[#0F1B3D] hover:bg-[#d4b658]"
                    >
                      Reconfigurar webhook
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const next = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 60_000);
                          await update.mutateAsync({
                            id: post.id,
                            patch: {
                              status: "scheduled",
                              error_message: null,
                              retry_count: 0,
                              next_retry_at: null,
                              scheduled_at: next.toISOString(),
                            },
                          });
                          toast.success("Reagendado — Vigia tentará no próximo minuto");
                        } catch (e) {
                          toast.error((e as Error).message);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-red-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 dark:bg-red-950/50 dark:text-red-200"
                    >
                      <RotateCw className="size-3" /> Tentar publicar de novo
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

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

function InstagramPreview({
  post,
  aspect,
}: {
  post: Post;
  aspect: "1:1" | "9:16";
}) {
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
      const { data } = await supabase.storage
        .from("post-media")
        .createSignedUrl(m[1], 3600);
      if (active) setSigned(data?.signedUrl ?? null);
    })();
    return () => {
      active = false;
    };
  }, [post.media_url]);

  const isVideo = post.media_type?.startsWith("video/");
  const aspectStyle =
    aspect === "9:16" ? { aspectRatio: "9 / 16" } : { aspectRatio: "1 / 1" };

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <div className="size-8 rounded-full bg-gradient-to-br from-pink-500 via-orange-400 to-yellow-400" />
        <span className="text-sm font-semibold">seu_perfil</span>
        <span className="ml-auto text-xs uppercase text-muted-foreground">
          {post.post_type}
        </span>
      </div>
      <div
        className="w-full bg-muted transition-all duration-500 ease-out"
        style={aspectStyle}
      >
        {!post.media_url && (
          <div className="grid h-full place-items-center text-muted-foreground">
            <ImageIcon className="size-16 opacity-30" />
          </div>
        )}
        {post.media_url && !signed && (
          <div className="h-full animate-pulse bg-muted" />
        )}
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
          {post.caption || (
            <span className="italic text-muted-foreground">sem legenda</span>
          )}
        </p>
      </div>
    </div>
  );
}

// ============== Reusable cards ==============

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        void navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? (
        <>
          <Check className="size-4 text-green-500" /> Copiado
        </>
      ) : (
        <>
          <Copy className="size-4" /> Copiar
        </>
      )}
    </Button>
  );
}

function HeyGenCards({
  avatarScript,
  screenCaptions,
  retentionHook,
}: {
  avatarScript: string;
  screenCaptions: string[];
  retentionHook: string;
}) {
  return (
    <div className="space-y-3">
      {avatarScript && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-2 text-sm font-bold">
              🎬 Roteiro do Avatar (HeyGen)
            </h4>
            <CopyButton text={avatarScript} />
          </div>
          <Textarea
            readOnly
            rows={4}
            value={avatarScript}
            className="mt-2 text-xs"
          />
        </div>
      )}
      {screenCaptions.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h4 className="text-sm font-bold">💬 Legendas de Tela</h4>
          <ul className="mt-2 space-y-2">
            {screenCaptions.map((c, i) => (
              <li
                key={i}
                className="flex items-start justify-between gap-2 rounded-md border border-border/60 bg-muted/30 p-2"
              >
                <span className="text-xs">{c}</span>
                <CopyButton text={c} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {retentionHook && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold">🪝 Gancho de Retenção</h4>
            <CopyButton text={retentionHook} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{retentionHook}</p>
        </div>
      )}
    </div>
  );
}

function ViralScoreCard({ score }: { score: number }) {
  const [animated, setAnimated] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const dur = 800;
    const t = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / dur);
      setAnimated(Math.round(score * p));
      if (p >= 1) clearInterval(t);
    }, 24);
    return () => clearInterval(t);
  }, [score]);

  const color =
    score >= 75
      ? "from-emerald-500 to-violet-500"
      : score >= 50
        ? "from-amber-500 to-pink-500"
        : "from-zinc-500 to-zinc-700";

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-3">
        <Flame className="size-5 text-amber-500" />
        <div className="flex-1">
          <h4 className="text-sm font-bold">Potencial Viral</h4>
          <p className="text-xs text-muted-foreground">
            Análise de engajamento (hook · CTA · hashtags · emojis)
          </p>
        </div>
        <div
          className={`bg-gradient-to-br ${color} grid size-14 place-items-center rounded-full text-lg font-black text-white shadow-lg`}
        >
          {animated}
        </div>
      </div>
      <Progress value={animated} className="mt-3" />
    </div>
  );
}

function DSVWarningCard({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/40">
      <div className="flex items-center gap-2">
        <AlertTriangle className="size-4 text-amber-600" />
        <h4 className="text-sm font-bold text-amber-900 dark:text-amber-100">
          Atenção DSV
        </h4>
      </div>
      <ul className="mt-2 ml-5 list-disc space-y-1 text-xs text-amber-800 dark:text-amber-200">
        {warnings.map((w, i) => (
          <li key={i}>{w}</li>
        ))}
      </ul>
    </div>
  );
}

function FormatToggle({
  value,
  onChange,
}: {
  value: PostType;
  onChange: (v: PostType) => void;
}) {
  const items: { type: PostType; label: string; Icon: typeof Frame }[] = [
    { type: "feed", label: "Feed", Icon: Frame },
    { type: "reels", label: "Reels", Icon: Clapperboard },
    { type: "carousel", label: "Carrossel", Icon: Frame },
    { type: "story", label: "Story", Icon: Smartphone },
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {items.map(({ type, label, Icon }) => {
        const active = value === type;
        return (
          <button
            key={type}
            type="button"
            onClick={() => onChange(type)}
            className={`group flex flex-col items-center gap-1.5 rounded-lg border-2 p-3 transition-all ${
              active
                ? "border-primary bg-primary/10 shadow-md shadow-primary/20"
                : "border-border bg-card hover:border-primary/40"
            }`}
          >
            <Icon
              className={`size-6 transition-transform ${active ? "scale-110 text-primary" : "text-muted-foreground"}`}
            />
            <span
              className={`text-xs font-semibold uppercase ${active ? "text-primary" : "text-muted-foreground"}`}
            >
              {label}
            </span>
          </button>
        );
      })}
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
  genState: GenState;
  progress: number;
  progressLabel: string;
  elapsed: number;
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
  aiResult: GeneratePostAIResponse | null;
  imageRetryAvailable: boolean;
  retryImage: () => void;
  validationError: string | null;
}

function EditMode(p: EditProps) {
  const isGenerating =
    p.genState !== "idle" && p.genState !== "done" && p.genState !== "error";

  // Build a virtual Post object for live preview
  const previewPost: Post = {
    id: "_preview",
    user_id: "",
    title: p.title || null,
    caption: p.caption,
    media_url: p.mediaUrl,
    media_type: p.mediaType,
    hashtags: p.hashtags,
    post_type: p.postType,
    scheduled_at: null,
    timezone: "America/Sao_Paulo",
    status: "draft",
    retry_count: 0,
    next_retry_at: null,
    awaiting_since: null,
    buffer_post_id: null,
    buffer_profile_id: null,
    service_update_id: null,
    posted_at: null,
    published_confirmed_at: null,
    quality_score: null,
    error_message: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    pending_approval: false,
    source: "manual",
    content_category: null,
    generation_metadata: {},
    previous_caption: null,
    external_post_url: null,
    last_publish_attempt_at: null,
    series_id: null,
    series_day: null,
  };

  return (
    <div className="space-y-4">
      {/* Format toggle with icons */}
      <div className="space-y-1.5">
        <Label>Formato</Label>
        <FormatToggle value={p.postType} onChange={p.setPostType} />
      </div>

      {/* Live preview with smooth aspect transition */}
      <InstagramPreview
        post={previewPost}
        aspect={p.postType === "feed" ? "1:1" : "9:16"}
      />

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
         {p.imageRetryAvailable && (
           <AccessControl mode="disable">
             <Button
               variant="outline"
               size="sm"
               className="w-full"
               onClick={p.retryImage}
             >
               <RotateCw className="size-4" /> Tentar gerar imagem novamente
             </Button>
           </AccessControl>
         )}
      </div>

      {/* AI generator */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
        <Label className="text-xs font-bold">✨ Gerar com IA</Label>
        <div className="mt-1.5 flex gap-2">
          <Input
            value={p.aiTopic}
            onChange={(e) => p.setAiTopic(e.target.value)}
            placeholder="Sobre o que é o post?"
            disabled={isGenerating}
          />
           <AccessControl mode="disable">
             <Button onClick={p.generateAI} disabled={isGenerating} size="sm">
               <Sparkles className="size-4" />
               {isGenerating
                 ? `${p.elapsed.toFixed(1)}s`
                 : "Gerar"}
             </Button>
           </AccessControl>
        </div>
        {(isGenerating || p.genState === "done") && (
          <div className="mt-3 space-y-1">
            <Progress value={p.progress} className="h-2" />
            <p className="text-xs text-muted-foreground">{p.progressLabel}</p>
          </div>
        )}
      </div>

      {/* AI Result extras */}
      {p.aiResult && (
        <>
          {p.aiResult.dsv_compliance && (
            <DSVWarningCard warnings={p.aiResult.dsv_compliance.warnings} />
          )}
          {typeof p.aiResult.viral_score === "number" && (
            <ViralScoreCard score={p.aiResult.viral_score} />
          )}
          {p.postType === "reels" && (
            <HeyGenCards
              avatarScript={p.aiResult.avatar_script}
              screenCaptions={p.aiResult.screen_captions}
              retentionHook={p.aiResult.retention_hook}
            />
          )}
          {p.aiResult.next_post_suggestion && (
            <div className="rounded-xl border border-violet-300 bg-violet-50 p-4 dark:border-violet-700 dark:bg-violet-950/40">
              <div className="flex items-center gap-2">
                <Link2 className="size-4 text-violet-600" />
                <h4 className="text-sm font-bold text-violet-900 dark:text-violet-100">
                  Continue a jornada amanhã
                </h4>
              </div>
              <p className="mt-1 text-xs text-violet-800 dark:text-violet-200">
                {p.aiResult.next_post_suggestion}
              </p>
            </div>
          )}
        </>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="cap">Legenda</Label>
          <span className="text-xs text-muted-foreground">
            {p.caption.length}/2200
          </span>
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
          <Input
            id="dt"
            type="date"
            value={p.date}
            onChange={(e) => p.setDate(e.target.value)}
          />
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

      {p.validationError && (
        <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
          <AlertTriangle className="size-4" />
          {p.validationError}
        </div>
      )}
    </div>
  );
}
