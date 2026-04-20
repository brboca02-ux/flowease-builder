import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useWorkflowStore } from "@/store/workflowStore";
import { Bug, X } from "lucide-react";

export function DebugPopover() {
  const debugNodeId = useWorkflowStore((s) => s.debugNodeId);
  const setDebugNode = useWorkflowStore((s) => s.setDebugNode);
  const getDebugSample = useWorkflowStore((s) => s.getDebugSample);
  const nodes = useWorkflowStore((s) => s.nodes);

  if (!debugNodeId) return null;
  const node = nodes.find((n) => n.id === debugNodeId);
  if (!node) return null;
  const sample = getDebugSample(debugNodeId);

  return (
    <Popover open onOpenChange={(v) => !v && setDebugNode(null)}>
      <PopoverTrigger asChild>
        <span className="fixed left-1/2 top-1/2 size-0 -translate-x-1/2 -translate-y-1/2" />
      </PopoverTrigger>
      <PopoverContent
        className="w-[420px] p-0"
        side="bottom"
        align="center"
        onInteractOutside={() => setDebugNode(null)}
      >
        <div className="flex items-center justify-between border-b p-3">
          <div className="flex items-center gap-2">
            <Bug className="size-4 text-primary" />
            <span className="text-sm font-semibold">Debug · {node.data.title}</span>
          </div>
          <button
            type="button"
            onClick={() => setDebugNode(null)}
            className="rounded p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="space-y-3 p-3">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Input
            </p>
            <pre className="max-h-40 overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed text-foreground">
              {JSON.stringify(sample.input, null, 2)}
            </pre>
          </div>
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-emerald-700">
              Output
            </p>
            <pre className="max-h-40 overflow-auto rounded-md bg-emerald-50 p-3 text-xs leading-relaxed text-foreground">
              {JSON.stringify(sample.output, null, 2)}
            </pre>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
