// Execution store — separated from workflowStore to avoid coupling.
// Tracks current run, mode, and per-node real-time status.
// Selectors are granular — components subscribe only to fields they need.

import { create } from "zustand";

export type ExecutionMode = "simulation" | "production";
export type NodeRunStatus = "idle" | "queued" | "running" | "success" | "error" | "empty_result";

export interface NodeRunState {
  status: NodeRunStatus;
  message?: string;
  errorCode?: string;
  durationMs?: number;
}

interface ExecutionState {
  mode: ExecutionMode;
  isRunning: boolean;
  currentExecutionId: string | null;
  currentWorkflowId: string | null;
  nodeStates: Record<string, NodeRunState>;
  lastResult: {
    status: "success" | "partial" | "error";
    durationMs: number;
    stepCount: number;
    errorSummary?: string;
  } | null;

  // actions
  setMode: (m: ExecutionMode) => void;
  startRun: (workflowId: string) => void;
  setNodeState: (id: string, s: NodeRunState) => void;
  finishRun: (result: ExecutionState["lastResult"], executionId: string | null) => void;
  reset: () => void;
}

export const useExecutionStore = create<ExecutionState>((set) => ({
  mode: "simulation",
  isRunning: false,
  currentExecutionId: null,
  currentWorkflowId: null,
  nodeStates: {},
  lastResult: null,

  setMode: (m) => set({ mode: m }),
  startRun: (workflowId) =>
    set({
      isRunning: true,
      currentWorkflowId: workflowId,
      currentExecutionId: null,
      nodeStates: {},
      lastResult: null,
    }),
  setNodeState: (id, s) =>
    set((state) => ({ nodeStates: { ...state.nodeStates, [id]: s } })),
  finishRun: (result, executionId) =>
    set({ isRunning: false, lastResult: result, currentExecutionId: executionId }),
  reset: () =>
    set({
      isRunning: false,
      currentExecutionId: null,
      currentWorkflowId: null,
      nodeStates: {},
      lastResult: null,
    }),
}));
