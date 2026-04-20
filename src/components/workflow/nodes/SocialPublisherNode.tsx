import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Bug, Instagram, Send } from "lucide-react";
import { useWorkflowStore, type AppNode } from "@/store/workflowStore";
import { cn } from "@/lib/utils";

function SocialPublisherNodeImpl({ id, data, selected }: NodeProps<AppNode>) {
  const runningNodeId = useWorkflowStore((s) => s.runningNodeId);
  const setDebugNode = useWorkflowStore((s) => s.setDebugNode);
  const isPulsing = runningNodeId === id;

  return (
    <div className={cn("af-node relative", selected && "is-selected", isPulsing && "is-pulsing")}>
      <Handle type="target" position={Position.Left} />
      <div
        className="h-1.5 w-full rounded-t-[12px]"
        style={{
          background: "linear-gradient(90deg, #2c4bff 0%, #e4405f 100%)",
        }}
        aria-hidden
      />
      <div className="flex items-start gap-3 p-4">
        <div className="relative shrink-0">
          <div
            className="grid size-10 place-items-center rounded-lg text-white shadow-sm"
            style={{ background: "#2c4bff" }}
          >
            <Send className="size-5" />
          </div>
          <div
            className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full ring-2 ring-white"
            style={{ background: "#e4405f" }}
            title="Publica no Instagram"
          >
            <Instagram className="size-3.5 text-white" />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold text-foreground">{data.title}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {data.subtitle ?? "Buffer → Instagram"}
          </p>
          <p className="mt-1 text-[11px] font-medium text-muted-foreground">
            Instagram Business · Draft
          </p>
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
    </div>
  );
}

export const SocialPublisherNode = memo(SocialPublisherNodeImpl);
