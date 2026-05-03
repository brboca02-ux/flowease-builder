 import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
 import { Suspense, lazy, useState, useEffect } from "react";
 import { useWorkflowStore } from "@/store/workflowStore";
 import { toast } from "sonner";
 import { z } from "zod";
 import { fallback, zodValidator } from "@tanstack/zod-adapter";
  import { useAuth } from "@/lib/auth";
  import { useProfile } from "@/lib/agenda-api";
 import { AppSidebar } from "@/components/layout/AppSidebar";
 import { Sparkles, AlertCircle, RefreshCw } from "lucide-react";
 import { Button } from "@/components/ui/button";
import { EditorHeader } from "@/components/layout/EditorHeader";
import { ConfigPanel } from "@/components/workflow/ConfigPanel";
import { CanvasErrorBoundary } from "@/components/workflow/CanvasErrorBoundary";
import { CanvasSkeleton } from "@/components/workflow/CanvasSkeleton";
import { TemplatesDialog } from "@/components/templates/TemplatesDialog";
import { DataStoreSheet } from "@/components/data-store/DataStoreSheet";
import { DebugPopover } from "@/components/workflow/DebugPopover";
import { AICopilotPanel } from "@/components/workflow/AICopilotPanel";
import { Monitor } from "lucide-react";
import { ProfileCompletionCall } from "@/components/profile/ProfileCompletionCall";

const WorkflowCanvas = lazy(() =>
  import("@/components/workflow/WorkflowCanvas").then((m) => ({ default: m.WorkflowCanvas })),
);

 import { redirect } from "@tanstack/react-router";
 import { calculateCompleteness } from "@/lib/profile-utils";
 import { supabase } from "@/integrations/supabase/client";
 
 const fluxosSearchSchema = z.object({
   mode: z.enum(['new']).optional()
 });
 
 export const Route = createFileRoute("/fluxos")({
   validateSearch: zodValidator(fluxosSearchSchema),
   beforeLoad: async ({ location, context }) => {
     const { queryClient } = context as any;
     const { data: { user } } = await supabase.auth.getUser();
     const session = !!user;
     
      // Allow visitors to view the editor structure
      if (!user) {
        // We don't redirect visitors anymore, but the AuthProvider handles auto-anon-login
        // if they are not already logged in. 
      }
 
     const userObj = user;
     if (userObj && !userObj.is_anonymous) {
       const profile = await queryClient.ensureQueryData({
         queryKey: ["content-profile", userObj.id],
         queryFn: async () => {
           const { data } = await supabase
             .from("user_content_profile")
             .select("*")
             .eq("user_id", userObj.id)
             .maybeSingle();
           return data;
         },
       });
 
        if (profile) {
          const { isAdapted } = calculateCompleteness(profile);
          if (!isAdapted) {
            throw redirect({
              to: "/agenda/ops",
              search: { 
                tab: "setup",
                redirect: `${location.pathname}${location.searchStr}${location.hash}`
              } as any,
            });
          }
        }
     }
   },
  head: () => ({
    meta: [
      { title: "Fluxos — Editor Visual de Automação" },
      {
        name: "description",
        content: "Crie fluxos visuais de automação com RSS, OpenAI, Webhooks e mais.",
      },
      { property: "og:title", content: "Fluxos — Editor Visual de Automação" },
      {
        property: "og:description",
        content: "Crie fluxos visuais de automação com RSS, OpenAI, Webhooks e mais.",
      },
    ],
  }),
  component: FluxosEditor,
});

   function FluxosEditor() {
     const { user, loading, isAnonymous, signOut, bootstrapStage, bootstrapError, retryBootstrap } = useAuth();
     const { mode } = useSearch({ from: '/fluxos' });
     const newWorkflow = useWorkflowStore((s) => s.newWorkflow);
    const { data: profile, isLoading: isProfileLoading } = useProfile();
    const navigate = useNavigate();
    const [templatesOpen, setTemplatesOpen] = useState(false);
   const [dataStoreOpen, setDataStoreOpen] = useState(false);
 
     useEffect(() => {
       if (mode === 'new') {
         newWorkflow();
         toast.success("Novo workflow preparado");
       }
     }, [mode]);
 
    // Reactive Guard: If profile becomes un-adapted
    useEffect(() => {
      // Visitors don't get redirected
      if (isAnonymous) return;
      
      if (!user || isProfileLoading || !profile) return;
      const { isAdapted } = calculateCompleteness(profile);
      if (!isAdapted) {
        const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        void navigate({ to: '/agenda/ops', search: { tab: 'setup', redirect: String(currentPath) } as any, replace: true });
      }
    }, [profile, isProfileLoading, user, isAnonymous, navigate]);
 
    if (loading || bootstrapStage === "authenticating" || bootstrapStage === "creating_profile") {
     return (
       <div className="grid h-screen w-screen place-items-center bg-background">
         <div className="flex flex-col items-center gap-4 text-center">
           <div className="size-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
           <p className="text-sm font-medium">Preparando ambiente de fluxos...</p>
         </div>
       </div>
     );
   }
 
   if (bootstrapStage === "failed") {
     return (
       <div className="grid h-screen w-screen place-items-center bg-background px-4">
         <div className="max-w-md w-full space-y-6 text-center border p-8 rounded-2xl bg-card shadow-sm">
           <AlertCircle className="mx-auto size-12 text-destructive" />
           <div className="space-y-2">
             <h1 className="text-xl font-bold">Falha no ambiente</h1>
             <p className="text-sm text-muted-foreground">{bootstrapError}</p>
           </div>
           <div className="flex flex-col gap-2">
             <Button onClick={() => void retryBootstrap()} className="w-full gap-2">
               <RefreshCw className="size-4" /> Tentar novamente
             </Button>
             <Button variant="ghost" onClick={() => void signOut()} className="w-full">Sair</Button>
           </div>
         </div>
       </div>
     );
   }

  return (
    <>
      <div className="grid h-screen w-screen place-items-center bg-background p-6 lg:hidden">
        <div className="max-w-md text-center">
          <Monitor className="mx-auto size-12 text-primary" />
          <h1 className="mt-4 text-2xl font-bold">Otimizado para Desktop</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            O editor de fluxos precisa de uma tela maior (mínimo 1024px). Abra em um computador.
          </p>
          <Link
            to="/"
            className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            Voltar à Agenda
          </Link>
        </div>
      </div>

      <div className="hidden h-screen w-screen flex-col overflow-hidden bg-background lg:flex">
        {/* Chamada inteligente para completar perfil (Banner + Modal) */}
        <ProfileCompletionCall />

        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card px-4">
          <Link to="/" className="flex items-center gap-2">
            <div
              className="grid size-7 place-items-center rounded-lg text-white shadow-sm"
              style={{
                background:
                  "linear-gradient(135deg, var(--brand-buffer) 0%, var(--brand-instagram) 100%)",
              }}
            >
              <span className="text-xs font-black">⚡</span>
            </div>
            <span className="text-sm font-bold">AutoFlow</span>
          </Link>
          <nav className="flex items-center gap-1 rounded-full border border-border bg-background p-1">
            <Link
              to="/"
              className="rounded-full px-3 py-1 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
            >
              📅 Agenda
            </Link>
            <Link
              to="/fluxos"
              className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
            >
              🔀 Fluxos
            </Link>
          </nav>
        </div>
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
