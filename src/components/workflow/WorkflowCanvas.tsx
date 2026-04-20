import { useCallback, useMemo, useRef } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  type Connection,
  type ReactFlowInstance,
  useReactFlow,
} from "@xyflow/react";
import { useWorkflowStore, type AppNode, type AppNodeType } from "@/store/workflowStore";
import { AppNodeComponent } from "./nodes/AppNode";
import { SocialPublisherNode } from "./nodes/SocialPublisherNode";
import { AnimatedEdge } from "./edges/AnimatedEdge";

const nodeTypes = {
  appNode: AppNodeComponent,
  socialPublisher: SocialPublisherNode,
};

const edgeTypes = {
  animated: AnimatedEdge,
};

function CanvasInner() {
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);
  const onNodesChange = useWorkflowStore((s) => s.onNodesChange);
  const onEdgesChange = useWorkflowStore((s) => s.onEdgesChange);
  const onConnect = useWorkflowStore((s) => s.onConnect);
  const selectNode = useWorkflowStore((s) => s.selectNode);
  const addNodeAt = useWorkflowStore((s) => s.addNodeAt);
  const isSimulating = useWorkflowStore((s) => s.isSimulating);
  const proMode = useWorkflowStore((s) => s.proMode);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const rfRef = useRef<ReactFlowInstance<AppNode> | null>(null);
  const { screenToFlowPosition } = useReactFlow();

  const isValidConnection = useCallback((conn: Connection | { source: string; target: string }) => {
    return conn.source !== conn.target;
  }, []);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const type = e.dataTransfer.getData("application/autoflow") as AppNodeType;
      if (!type) return;
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      addNodeAt(type, position);
    },
    [addNodeAt, screenToFlowPosition],
  );

  const bgClass = useMemo(() => (proMode ? "af-canvas-pro" : "af-canvas"), [proMode]);

  return (
    <div ref={wrapperRef} className={`relative h-full w-full ${bgClass}`}>
      <ReactFlow<AppNode>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        onNodeClick={(_, node) => selectNode(node.id)}
        onPaneClick={() => selectNode(null)}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onInit={(inst) => {
          rfRef.current = inst;
        }}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={{ type: "animated" }}
        className="!bg-transparent"
      >
        <Background gap={22} size={1} color="transparent" />
        <Controls className="!shadow-lg" />
        <MiniMap pannable zoomable className="!bg-white/80 !border !border-border" />
      </ReactFlow>
      {isSimulating && <div className="af-sim-overlay" />}
    </div>
  );
}

export function WorkflowCanvas() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  );
}
