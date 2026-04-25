import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Loader2, Save, Zap } from "lucide-react";
import { diffWords } from "diff";
import { toast } from "sonner";
import {
  useApplyRegenerate,
  useDuplicateAsDraft,
  type Post,
  type RegenerateResult,
} from "@/lib/agenda-api";
import { cn } from "@/lib/utils";

export interface CompareDialogData {
  id: string;
  result: RegenerateResult;
  source: Post;
}

export function CompareDialog({
  data,
  onClose,
  replaceLabel = "Aceitar nova",
  draftLabel = "Salvar como rascunho",
}: {
  data: CompareDialogData;
  onClose: () => void;
  /** Texto do botão "Substituir / Aceitar". Mude para algo como "Substituir rascunho" quando estiver na tela de Rascunhos. */
  replaceLabel?: string;
  draftLabel?: string;
}) {
  const apply = useApplyRegenerate();
  const duplicate = useDuplicateAsDraft();
  const { previous, next } = data.result;
  const diff = diffWords(previous.caption, next.caption);

  async function accept() {
    try {
      await apply.mutateAsync({ id: data.id, previous, next });
      toast.success("Versão nova aplicada");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function saveAsDraft() {
    try {
      await duplicate.mutateAsync({
        source: data.source,
        overrides: { title: next.title, caption: next.caption, hashtags: next.hashtags },
      });
      toast.success("Rascunho salvo · munição acumulada", {
        description: "Veja em Rascunhos a qualquer momento.",
        action: {
          label: "Ver rascunhos",
          onClick: () => {
            window.location.href = "/agenda/acelera-ia?tab=drafts";
          },
        },
      });
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Comparar versões</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border border-border p-3">
            <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Antes</p>
            {previous.title && <p className="mb-1 text-sm font-semibold">{previous.title}</p>}
            <p className="whitespace-pre-line text-sm">{previous.caption}</p>
          </div>
          <div className="rounded-md border-2 border-primary p-3">
            <p className="mb-2 text-xs font-bold uppercase text-primary">Depois</p>
            {next.title && <p className="mb-1 text-sm font-semibold">{next.title}</p>}
            <p className="whitespace-pre-line text-sm">{next.caption}</p>
          </div>
        </div>
        <div className="rounded-md border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Diff</p>
          <p className="whitespace-pre-wrap text-xs">
            {diff.map((part, i) => (
              <span
                key={i}
                className={cn(
                  part.added && "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400",
                  part.removed && "bg-destructive/20 text-destructive line-through",
                )}
              >
                {part.value}
              </span>
            ))}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Manter original
          </Button>
          <Button variant="outline" onClick={saveAsDraft} disabled={duplicate.isPending}>
            {duplicate.isPending ? (
              <Loader2 className="mr-1 size-4 animate-spin" />
            ) : (
              <Save className="mr-1 size-4" />
            )}
            {draftLabel}
          </Button>
          <Button onClick={accept} disabled={apply.isPending}>
            {apply.isPending ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Zap className="mr-1 size-4" />}
            {replaceLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
