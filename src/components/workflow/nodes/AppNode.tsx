import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Bug, AlertTriangle } from "lucide-react";
import { NODE_REGISTRY } from "./nodeRegistry";
import { useWorkflowStore, type AppNode } from "@/store/workflowStore";
import { cn } from "@/lib/utils";

function AppNodeImpl({ id, data, selected }: NodeProps<AppNode>) {
  const meta = NODE_REGISTRY[data.type];
  const Icon = meta.icon;
  const runningNodeId = useWorkflowStore((s) => s.runningNodeId);
  const setDebugNode = useWorkflowStore((s) => s.setDebugNode);
  const isPulsing = runningNodeId === id;

  const hasConfig = Object.keys(data.config ?? {}).length > 0;

  return (
    <div
      className={cn("af-node relative", selected && "is-selected", isPulsing && "is-pulsing")}
      data-node-type={data.type}
    >
      <Handle type="target" position={Position.Left} />
      <div
        className="h-1.5 w-full rounded-t-[12px]"
        style={{ background: meta.color }}
        aria-hidden
      />
      <div className="flex items-start gap-3 p-4">
        <div
          className="grid size-10 shrink-0 place-items-center rounded-lg text-white shadow-sm"
          style={{ background: meta.color }}
        >
          <Icon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-foreground">{data.title}</h3>
            {!hasConfig && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                title="Configure este módulo"
              >
                <AlertTriangle className="size-3" /> config
              </span>
            )}
          </div>
          {data.subtitle && (
            <p className="truncate text-xs text-muted-foreground">{data.subtitle}</p>
          )}
          {data.status && (
            <p className="mt-1 text-[11px] font-medium text-muted-foreground">{data.status}</p>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setDebugNode(id);
          }}
          className="rounded-md p-1 text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground"
          title="Debug passo a passo"
          aria-label="Debug node"
        >
          <Bug className="size-4" />
        </button>
      </div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

export const AppNodeComponent = memo(AppNodeImpl);
