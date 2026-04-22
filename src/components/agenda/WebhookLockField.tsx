/**
 * Campo de URL de webhook com cadeado 🔒.
 * Persistido em user_credentials. Edição requer destravar.
 */
import { useEffect, useState } from "react";
import { Lock, LockOpen, Trash2, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  useWebhookCredentials,
  useUpsertWebhook,
  useDeleteWebhook,
  type WebhookSlot,
} from "@/lib/agenda-api";

interface Props {
  slot: WebhookSlot;
  title: string;
  subtitle: string;
  /** Se houver URL legacy no localStorage e nada salvo no banco, migra automaticamente. */
  migrateFromLocalStorage?: boolean;
}

const LEGACY_KEY = "make_webhook_url";
const UNLOCK_DURATION_MS = 60_000;

export function WebhookLockField({ slot, title, subtitle, migrateFromLocalStorage }: Props) {
  const { data: credentials = [] } = useWebhookCredentials();
  const upsert = useUpsertWebhook();
  const remove = useDeleteWebhook();

  const credential = credentials.find((c) => c.slot === slot);
  const [unlocked, setUnlocked] = useState(false);
  const [draftUrl, setDraftUrl] = useState("");

  // Auto-migra do localStorage só na 1ª carga, só para o primary
  useEffect(() => {
    if (!migrateFromLocalStorage) return;
    if (credentials.length === 0) return; // ainda carregando? espera
    if (credential) return; // já tem no banco
    try {
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy && legacy.startsWith("https://")) {
        upsert.mutate(
          { slot, url: legacy },
          {
            onSuccess: () => {
              localStorage.removeItem(LEGACY_KEY);
              toast.success("Webhook migrado para armazenamento permanente.");
            },
          },
        );
      }
    } catch {
      /* ignore */
    }
  }, [migrateFromLocalStorage, credential, credentials.length, slot, upsert]);

  // Auto-trava após 60s
  useEffect(() => {
    if (!unlocked) return;
    const t = setTimeout(() => {
      setUnlocked(false);
      setDraftUrl("");
    }, UNLOCK_DURATION_MS);
    return () => clearTimeout(t);
  }, [unlocked]);

  const handleUnlock = () => {
    setDraftUrl(credential?.url ?? "");
    setUnlocked(true);
  };

  const handleSave = async () => {
    const url = draftUrl.trim();
    if (!url) {
      toast.error("URL não pode ficar vazia.");
      return;
    }
    try {
      await upsert.mutateAsync({ slot, url });
      toast.success(`Webhook ${slot === "make_primary" ? "principal" : "backup"} salvo permanentemente 🔒`);
      setUnlocked(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Remover webhook ${slot === "make_primary" ? "principal" : "backup"}?`)) return;
    try {
      await remove.mutateAsync(slot);
      toast.success("Webhook removido.");
      setUnlocked(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const heartbeatStatus = credential?.last_heartbeat_status ?? null;
  const heartbeatColor =
    heartbeatStatus === "ok"
      ? "text-emerald-600"
      : heartbeatStatus === "failed"
        ? "text-destructive"
        : "text-muted-foreground";
  const heartbeatLabel =
    heartbeatStatus === "ok"
      ? "Heartbeat OK"
      : heartbeatStatus === "failed"
        ? "Heartbeat falhou"
        : "Aguardando 1º heartbeat";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-semibold">{title}</Label>
        {credential && (
          <div className={cn("flex items-center gap-1 text-[10px] font-medium", heartbeatColor)}>
            {heartbeatStatus === "ok" ? (
              <CheckCircle2 className="size-3" />
            ) : heartbeatStatus === "failed" ? (
              <AlertCircle className="size-3" />
            ) : (
              <span className="size-2 rounded-full bg-muted-foreground/40" />
            )}
            {heartbeatLabel}
          </div>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">{subtitle}</p>

      <div className="flex gap-2">
        <Input
          value={unlocked ? draftUrl : credential?.url ?? ""}
          onChange={(e) => setDraftUrl(e.target.value.trim())}
          placeholder={slot === "make_primary"
            ? "https://hook.eu2.make.com/abc123..."
            : "https://hook.eu2.make.com/backup... (opcional)"}
          readOnly={!unlocked}
          className={cn(
            "font-mono text-xs",
            !unlocked && "bg-muted/40 cursor-not-allowed",
            unlocked && "ring-1 ring-amber-500/40",
          )}
        />
        {!unlocked ? (
          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={handleUnlock}
            title="Destravar para editar"
            className="shrink-0"
          >
            <Lock className="size-4 text-emerald-600" />
          </Button>
        ) : (
          <>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={upsert.isPending}
              className="shrink-0 gap-1.5"
            >
              {upsert.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <LockOpen className="size-3.5" />}
              Salvar
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => {
                setUnlocked(false);
                setDraftUrl("");
              }}
              title="Cancelar"
              className="shrink-0"
            >
              ✕
            </Button>
          </>
        )}
      </div>

      {credential && (
        <div className="flex items-center justify-between text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Lock className="size-3" /> Salvo em armazenamento permanente
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleDelete}
            className="h-6 gap-1 text-[10px] text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-3" />
            Remover
          </Button>
        </div>
      )}

      {unlocked && (
        <p className="text-[10px] text-amber-600 dark:text-amber-400">
          ⏱ Editor abre por 60s. Após esse tempo, o cadeado trava de novo automaticamente.
        </p>
      )}
    </div>
  );
}
