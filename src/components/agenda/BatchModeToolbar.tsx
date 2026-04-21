import { Button } from "@/components/ui/button";
import { useDeletePost, useDuplicatePost, usePostsRange } from "@/lib/agenda-api";
import { Copy, Trash2, X } from "lucide-react";
import { toast } from "sonner";

interface Props {
  selectedIds: string[];
  onClear: () => void;
  onDone: () => void;
}

export function BatchModeToolbar({ selectedIds, onClear, onDone }: Props) {
  const del = useDeletePost();
  const dup = useDuplicatePost();
  const { data: posts = [] } = usePostsRange(
    new Date(Date.now() - 30 * 86400000).toISOString(),
    new Date(Date.now() + 60 * 86400000).toISOString(),
  );

  async function handleDelete() {
    if (!confirm(`Excluir ${selectedIds.length} posts?`)) return;
    for (const id of selectedIds) await del.mutateAsync(id);
    toast.success(`${selectedIds.length} posts excluídos`);
    onClear();
  }

  async function handleDuplicate() {
    const map = new Map(posts.map((p) => [p.id, p]));
    let n = 0;
    for (const id of selectedIds) {
      const src = map.get(id);
      if (!src) continue;
      await dup.mutateAsync({ source: src });
      n++;
    }
    toast.success(`${n} posts duplicados como rascunho`);
    onClear();
  }

  return (
    <div className="flex items-center gap-2 border-b border-primary/30 bg-primary/5 px-4 py-2">
      <span className="text-sm font-medium">{selectedIds.length} selecionados</span>
      <div className="ml-auto flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={handleDuplicate} disabled={selectedIds.length === 0}>
          <Copy className="size-4" /> Duplicar
        </Button>
        <Button size="sm" variant="outline" onClick={handleDelete} disabled={selectedIds.length === 0}>
          <Trash2 className="size-4" /> Excluir
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          <X className="size-4" /> Sair
        </Button>
      </div>
    </div>
  );
}
