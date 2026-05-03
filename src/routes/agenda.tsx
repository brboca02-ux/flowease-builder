import { createFileRoute, Outlet, Link, useNavigate, useMatches, useLocation } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "@/lib/auth";
import { useProfile, usePendingApprovalCount, useGlobalRealtimeSync } from "@/lib/agenda-api";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  LayoutDashboard,
  FileText,
  Settings,
  Activity,
  LogOut,
  Workflow,
  Inbox,
  CheckSquare,
  Bug,
  PlugZap,
  FileEdit,
  TrendingUp,
  ListOrdered,
   Sparkles,
   AlertCircle,
   RefreshCw,
} from "lucide-react";
import { SystemHealthBanner } from "@/components/agenda/SystemHealthBanner";
 import { ProfileCompletionCall } from "@/components/profile/ProfileCompletionCall";
 import { RegistrationSuccessDialog } from "@/components/profile/RegistrationSuccessDialog";

 import { redirect } from "@tanstack/react-router";
  import { calculateCompleteness } from "@/lib/profile-utils";
  import { isSafePath } from "@/lib/utils";
 import { supabase } from "@/integrations/supabase/client";
 
 export const Route = createFileRoute("/agenda")({
   beforeLoad: async ({ location, context }) => {
     console.log("[Route:Agenda:beforeLoad] Path:", location.pathname);
     const { queryClient } = context as any;
     
     // 1. Get user session
     const { data: { user } } = await supabase.auth.getUser();
     const session = !!user;
     
     // 2. Redirect to login if NO session AND not an anonymous user
     // (Anonymous sign-in happens in AuthProvider, but here we enforce protection)
     if (!user) {
       console.log("[Route:Agenda:beforeLoad] No session found, redirecting to login");
       throw redirect({
         to: "/login",
         search: {
           redirect: `${location.pathname}${location.searchStr}${location.hash}`,
         },
       });
     }
 
     // 3. If session exists and NOT anonymous, check if profile is validated
     const userObj = user;
     if (userObj && !userObj.is_anonymous) {
       // Fetch profile from cache or DB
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
 
       // Logic removed from beforeLoad to allow more flexible rendering within layout
       // The reactive guard in AgendaLayout handles navigation for non-adapted users.
     }
   },
  head: () => ({
    meta: [
      { title: "Agenda Instagram — AutoFlow Academy" },
      {
        name: "description",
        content: "Calendário semanal para criar, agendar e publicar posts do Instagram via Make.com.",
      },
      { property: "og:title", content: "Agenda Instagram — AutoFlow Academy" },
      {
        property: "og:description",
        content: "Calendário semanal para criar, agendar e publicar posts do Instagram via Make.com.",
      },
    ],
  }),
  component: AgendaLayout,
  notFoundComponent: AgendaNotFound,
});

interface TabDef {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact: boolean;
}

const TABS: TabDef[] = [
  { to: "/agenda", label: "Calendário", icon: Calendar, exact: true },
  { to: "/agenda/hoje", label: "Hoje", icon: LayoutDashboard, exact: true },
  { to: "/agenda/fila", label: "Fila", icon: ListOrdered, exact: true },
  { to: "/agenda/acelera-ia", label: "Acelera IA", icon: Sparkles, exact: true },
  { to: "/agenda/aprovacao", label: "Aprovação", icon: CheckSquare, exact: true },
  { to: "/agenda/trends", label: "Tendências", icon: TrendingUp, exact: true },
  { to: "/agenda/templates", label: "Templates", icon: FileText, exact: true },
  { to: "/agenda/ops", label: "Operações", icon: Activity, exact: false },
];

const WORLDS = [
  { to: "/agenda", label: "Agenda", icon: Calendar, matchPrefix: ["/", "/agenda"] },
  { to: "/fluxos", label: "Fluxos", icon: Workflow, matchPrefix: ["/fluxos"] },
];

      function AgendaLayout() {
        const { user, authStatus, signOut, isAnonymous, accessLevel, bootstrapStage, bootstrapError, retryBootstrap } = useAuth();
        const [successOpen, setSuccessOpen] = useState(false);
     const navigate = useNavigate();
     const location = useLocation();
     const { data: profile, isLoading: isProfileLoading } = useProfile();
   
      // Reactive Guard: If profile becomes un-adapted while browsing restricted sub-routes
      useEffect(() => {
        // Allow visitors to explore
        if (isAnonymous) return;
        
        if (!user || isProfileLoading || !profile) return;
        
        const { isAdapted } = calculateCompleteness(profile);
        const isSetupPage = location.pathname.startsWith('/agenda/ops');
        
        // If incomplete, only allow /agenda and /agenda/ops
        const isAllowedForIncomplete = location.pathname === '/agenda' || location.pathname.startsWith('/agenda/ops');
        
        if (!isAdapted && !isAllowedForIncomplete) {
          console.warn("[Reactive-Guard] Profile incomplete. Guiding to setup.");
          const currentPath = `${location.pathname}${location.searchStr}${location.hash}`;
          const redirectTarget = isSafePath(currentPath) ? currentPath : '/agenda';
          void navigate({ to: '/agenda/ops', search: { tab: 'setup', redirect: String(redirectTarget) } as any, replace: true });
        }
      }, [profile, isProfileLoading, location.pathname, user, isAnonymous]);
 
     // Mantém todas as queries da área /agenda em sincronia com o banco em tempo real.
     useGlobalRealtimeSync();
   
     if (authStatus === "loading" || bootstrapStage === "authenticating" || bootstrapStage === "creating_profile") {
      return (
        <div className="grid min-h-screen place-items-center bg-background">
          <div className="flex flex-col items-center gap-4 text-center">
            <div className="relative">
              <div className="size-12 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center">
                <Sparkles className="size-5 text-primary animate-pulse" />
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold uppercase tracking-widest text-foreground">
                {bootstrapStage === "creating_profile" ? "Preparando seu ambiente" : "Autenticando"}
              </p>
              <p className="text-xs text-muted-foreground">
                {bootstrapStage === "creating_profile" ? "Garantindo que tudo esteja pronto para você..." : "Validando acesso..."}
              </p>
            </div>
          </div>
        </div>
      );
    }

   if (bootstrapStage === "failed") {
     return (
       <div className="grid min-h-screen place-items-center bg-background px-4">
         <div className="max-w-md w-full space-y-6 text-center">
           <div className="mx-auto size-16 rounded-full bg-destructive/10 flex items-center justify-center">
             <AlertCircle className="size-8 text-destructive" />
           </div>
           <div className="space-y-2">
             <h1 className="text-xl font-bold">Não conseguimos preparar seu perfil</h1>
             <p className="text-sm text-muted-foreground leading-relaxed">
               Ocorreu uma falha técnica ao configurar seu ambiente inicial. 
               Isso pode ser um problema temporário de conexão.
             </p>
             {bootstrapError && (
               <pre className="mt-4 p-3 bg-muted rounded-lg text-[10px] font-mono text-destructive text-left overflow-auto max-h-32">
                 {bootstrapError}
               </pre>
             )}
           </div>
           <div className="flex flex-col gap-2">
             <Button onClick={() => void retryBootstrap()} className="w-full gap-2">
               <RefreshCw className="size-4" /> Tentar novamente
             </Button>
             <Button variant="ghost" onClick={() => void signOut()} className="w-full">
               Sair e entrar de novo
             </Button>
           </div>
         </div>
       </div>
     );
   }

   return (
     <div className="flex h-screen flex-col bg-background">
       <RegistrationSuccessDialog 
         open={successOpen} 
         onOpenChange={setSuccessOpen}
       />
       {/* Chamada inteligente para completar perfil (Banner + Modal) */}
       <ProfileCompletionCall />

       {accessLevel === 'guest_readonly' && (
         <div className="bg-primary/10 px-4 py-1.5 text-center text-[11px] font-semibold text-primary shadow-sm border-b border-primary/20 animate-in fade-in slide-in-from-top duration-500">
           ✨ Você está em modo visitante. Explore a plataforma, mas faça login e conclua seu cadastro para usar todas as funções.
           <Link to="/login" className="ml-2 rounded-md bg-primary px-2 py-0.5 text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm">Entrar / Criar Conta</Link>
         </div>
       )}
       {accessLevel === 'authenticated_incomplete' && (
         <div className="bg-amber-500/10 px-4 py-1.5 text-center text-[11px] font-semibold text-amber-700 shadow-sm border-b border-amber-500/20 animate-in fade-in slide-in-from-top duration-500">
           ⚠️ Falta pouco para liberar acesso completo. Conclua seu cadastro para continuar.
           <Link to="/agenda/ops" search={{ tab: 'setup' } as any} className="ml-2 rounded-md bg-amber-600 px-2 py-0.5 text-white hover:bg-amber-700 transition-colors shadow-sm">Concluir Agora</Link>
         </div>
       )}
      {/* Header — fixed, never scrolls */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4">
        <div className="flex items-center gap-4">
          <Link to="/agenda" className="flex items-center gap-2">
            <div
              className="grid size-8 place-items-center rounded-lg text-white shadow-sm"
              style={{
                background:
                  "linear-gradient(135deg, var(--brand-buffer) 0%, var(--brand-instagram) 100%)",
              }}
            >
              <span className="text-sm font-black">⚡</span>
            </div>
            <span className="text-sm font-bold">AutoFlow</span>
          </Link>
          <WorldSwitcher />
        </div>
        <div className="flex items-center gap-2">
          {profile && !profile.buffer_connected && (
            <span className="hidden rounded-full bg-yellow-500/15 px-2 py-1 text-[11px] font-medium text-yellow-700 md:inline">
              Make.com não conectado
            </span>
          )}
          <span className="hidden text-xs font-medium text-muted-foreground md:inline">
            {isAnonymous ? "Sessão Visitante" : user?.email}
          </span>
          <Button variant="ghost" size="sm" onClick={() => void signOut()} title={isAnonymous ? "Limpar Sessão" : "Sair"}>
            <LogOut className="size-4" />
          </Button>
        </div>
      </header>

      {/* Tab nav — fixed, sliding indicator */}
      <TabNav />

      {/* Global system health banner (jobs travados, autopilot com erro). */}
      <SystemHealthBanner />

      {/* Main content — independent scroll area */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}

/**
 * Pill switcher between Agenda (/) and Fluxos (/fluxos).
 * Animated background pill via framer-motion layoutId.
 */
function WorldSwitcher() {
  const matches = useMatches();
  const currentPath = matches[matches.length - 1]?.pathname ?? "/";

  const activeIdx = WORLDS.findIndex((w) =>
    w.matchPrefix.some((p) =>
      p === "/"
        ? currentPath === "/" || currentPath.startsWith("/agenda")
        : currentPath.startsWith(p),
    ),
  );

  return (
    <nav className="flex items-center gap-0.5 rounded-full border border-border bg-background p-0.5">
      {WORLDS.map((w, i) => {
        const Icon = w.icon;
        const isActive = i === activeIdx;
        return (
          <Link
            key={w.to}
            to={w.to}
            className="relative z-10 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
          >
            {isActive && (
              <motion.span
                layoutId="world-switcher-pill"
                className="absolute inset-0 -z-10 rounded-full bg-primary"
                transition={{ type: "spring", stiffness: 380, damping: 30 }}
              />
            )}
            <Icon
              className={`size-3.5 transition-colors ${
                isActive ? "text-primary-foreground" : "text-muted-foreground"
              }`}
            />
            <span
              className={`transition-colors ${
                isActive ? "text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              {w.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Tab nav for /agenda/* with a sliding underline indicator.
 * - Tracks the active tab's bounding rect via ref map.
 * - Animates a `<motion.div>` between tabs using layoutId.
 */
function TabNav() {
  const matches = useMatches();
  const currentPath = matches[matches.length - 1]?.pathname ?? "/agenda";
  const tabRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);
  const { data: pendingCount = 0 } = usePendingApprovalCount();

  // Find active tab — most-specific (longest matching prefix) wins
  const activeTab =
    [...TABS]
      .sort((a, b) => b.to.length - a.to.length)
      .find((t) => (t.exact ? currentPath === t.to : currentPath.startsWith(t.to))) ?? TABS[0];

  useLayoutEffect(() => {
    const el = tabRefs.current.get(activeTab.to);
    const container = containerRef.current;
    if (!el || !container) return;
    const elRect = el.getBoundingClientRect();
    const cRect = container.getBoundingClientRect();
    setIndicator({ left: elRect.left - cRect.left, width: elRect.width });
  }, [activeTab.to, currentPath]);

  return (
    <nav
      ref={containerRef}
      className="relative flex shrink-0 items-center gap-1 border-b border-border bg-card px-4"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.to === activeTab.to;
        const showBadge = tab.to === "/agenda/aprovacao" && pendingCount > 0;
        const showNew = tab.to === "/agenda/acelera-ia";
        return (
          <Link
            key={tab.to}
            to={tab.to}
            ref={(el) => {
              if (el) tabRefs.current.set(tab.to, el);
              else tabRefs.current.delete(tab.to);
            }}
            className={`relative flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors ${
              isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="size-3.5" />
            {tab.label}
            {showBadge && (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                {pendingCount}
              </span>
            )}
            {showNew && (
              <span className="ml-0.5 inline-flex h-4 items-center justify-center rounded-full bg-gradient-to-r from-amber-400 to-amber-600 px-1.5 text-[9px] font-black uppercase tracking-wider text-slate-950 shadow-[0_0_10px_-2px_rgba(212,175,55,0.7)]">
                Novo
              </span>
            )}
          </Link>
        );
      })}
      {indicator && (
        <motion.span
          layoutId="agenda-tab-indicator"
          className="absolute bottom-0 h-[2px] rounded-full bg-primary"
          initial={false}
          animate={{ left: indicator.left, width: indicator.width }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
        />
      )}
    </nav>
  );
}

function AgendaNotFound() {
  return (
    <div className="grid h-full place-items-center px-4">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <Inbox className="size-7 text-muted-foreground" />
        </div>
        <h2 className="text-lg font-semibold">Página da agenda não encontrada</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          A página que você procura não existe dentro da agenda.
        </p>
        <Link
          to="/agenda"
          className="mt-4 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Voltar ao calendário
        </Link>
      </div>
    </div>
  );
}
