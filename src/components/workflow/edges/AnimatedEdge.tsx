import { useState } from "react";
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
  useReactFlow,
} from "@xyflow/react";
import { useWorkflowStore } from "@/store/workflowStore";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

export function AnimatedEdge(props: EdgeProps) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition } = props;
  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });
  const isSimulating = useWorkflowStore((s) => s.isSimulating);
  const { setEdges } = useReactFlow();
  const [ignoreErrors, setIgnoreErrors] = useState(false);
  const [open, setOpen] = useState(false);

  const midX = (sourceX + targetX) / 2;
  const midY = (sourceY + targetY) / 2;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        className={`af-edge-path ${isSimulating ? "is-running" : ""}`}
      />
      {isSimulating && (
        <circle r="4" className="af-edge-traveler">
          <animateMotion dur="1.4s" repeatCount="indefinite" path={edgePath} />
        </circle>
      )}
      <EdgeLabelRenderer>
        <div
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${midX}px, ${midY}px)`,
            pointerEvents: "all",
          }}
          className="nodrag nopan"
        >
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="grid size-5 place-items-center rounded-full border border-border bg-white text-[10px] font-bold text-muted-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
                title="Configurar lógica"
              >
                ⋯
              </button>
            </PopoverTrigger>
            <PopoverContent side="top" className="w-64 p-3">
              <p className="mb-2 text-xs font-semibold text-foreground">Configurar Lógica</p>
              <div className="flex items-center justify-between">
                <Label htmlFor={`ignore-${id}`} className="text-xs">
                  Ignorar erros e continuar
                </Label>
                <Switch
                  id={`ignore-${id}`}
                  checked={ignoreErrors}
                  onCheckedChange={setIgnoreErrors}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setEdges((eds) => eds.filter((e) => e.id !== id));
                  setOpen(false);
                }}
                className="mt-3 w-full rounded-md bg-destructive/10 px-2 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/20"
              >
                Remover conexão
              </button>
            </PopoverContent>
          </Popover>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
