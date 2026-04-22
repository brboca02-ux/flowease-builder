import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useUpdatePost } from "@/lib/agenda-api";
import type { Post } from "@/lib/agenda-api";
import { toast } from "sonner";

export function ResolveErrorWizard({ post, onClose }: { post: Post | null; onClose: () => void }) {
  const update = useUpdatePost();
  if (!post) return null;

  async function retry() {
    try {
      await update.mutateAsync({
        id: post!.id,
        patch: { status: "scheduled", error_message: null, retry_count: 0, next_retry_at: null },
      });
      toast.success("Post reagendado para nova tentativa");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function toDraft() {
    try {
      await update.mutateAsync({
        id: post!.id,
        patch: { status: "draft", error_message: null },
      });
      toast.success("Post movido para rascunho");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resolver erro</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3">
            <p className="text-xs font-mono text-destructive">{post.error_message}</p>
          </div>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p><strong>O que fazer?</strong></p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Se for problema de mídia: edite o post e re-faça o upload.</li>
              <li>Se for falha temporária da automação: tente novamente.</li>
              <li>Mover para rascunho para revisar antes de reagendar.</li>
            </ul>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={toDraft}>Mover para rascunho</Button>
            <Button onClick={retry}>Tentar novamente</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
