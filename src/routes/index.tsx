import { createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy, useState } from "react";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { EditorHeader } from "@/components/layout/EditorHeader";
import { ConfigPanel } from "@/components/workflow/ConfigPanel";
import { CanvasErrorBoundary } from "@/components/workflow/CanvasErrorBoundary";
import { CanvasSkeleton } from "@/components/workflow/CanvasSkeleton";
import { TemplatesDialog } from "@/components/templates/TemplatesDialog";
import { DataStoreSheet } from "@/components/data-store/DataStoreSheet";
import { DebugPopover } from "@/components/workflow/DebugPopover";
import { AICopilotPanel } from "@/components/workflow/AICopilotPanel";
import { Monitor } from "lucide-react";

const WorkflowCanvas = lazy(() =>
  import("@/components/workflow/WorkflowCanvas").then((m) => ({ default: m.WorkflowCanvas })),
);

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AutoFlow Academy — Automação Visual No-Code para Marketing de Conteúdo" },
      {
        name: "description",
        content:
          "Crie fluxos de automação visuais com RSS, OpenAI, Google Sheets e Buffer. Plataforma educacional no-code para criadores de conteúdo.",
      },
      { property: "og:title", content: "AutoFlow Academy — Automação Visual No-Code" },
      {
        property: "og:description",
        content: "Plataforma educacional de automação visual para marketing de conteúdo.",
      },
    ],
  }),
  component: EditorPage,
});

function EditorPage() {
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [dataStoreOpen, setDataStoreOpen] = useState(false);

  return (
    <>
      {/* Mobile/tablet notice */}
      <div className="grid h-screen w-screen place-items-center bg-background p-6 lg:hidden">
        <div className="max-w-md text-center">
          <Monitor className="mx-auto size-12 text-primary" />
          <h1 className="mt-4 text-2xl font-bold">Otimizado para Desktop</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            O AutoFlow Academy precisa de uma tela maior (mínimo 1024px) para a melhor experiência
            de canvas. Abra em um computador para começar a automatizar.
          </p>
        </div>
      </div>

      {/* Desktop editor */}
      <div className="hidden h-screen w-screen flex-col overflow-hidden bg-background lg:flex">
        <EditorHeader />
        <div className="flex flex-1 overflow-hidden">
          <AppSidebar
            onOpenTemplates={() => setTemplatesOpen(true)}
            onOpenDataStore={() => setDataStoreOpen(true)}
          />
          <main className="relative flex-1 overflow-hidden">
            <CanvasErrorBoundary>
              <Suspense fallback={<CanvasSkeleton />}>
                <WorkflowCanvas />
              </Suspense>
            </CanvasErrorBoundary>
            <AICopilotPanel />
          </main>
          <ConfigPanel />
        </div>
        <TemplatesDialog open={templatesOpen} onOpenChange={setTemplatesOpen} />
        <DataStoreSheet open={dataStoreOpen} onOpenChange={setDataStoreOpen} />
        <DebugPopover />
      </div>
    </>
  );
}
