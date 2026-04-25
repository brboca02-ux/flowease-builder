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
} from "lucide-react";
import { SystemHealthBanner } from "@/components/agenda/SystemHealthBanner";

export const Route = createFileRoute("/agenda")({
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
  { to: "/agenda/health", label: "Dashboard", icon: Activity, exact: true },
  { to: "/agenda/debug", label: "Debug", icon: Bug, exact: true },
  { to: "/agenda/setup-make", label: "Setup Make", icon: PlugZap, exact: true },
  { to: "/agenda/settings", label: "Ajustes", icon: Settings, exact: true },
];

const WORLDS = [
  { to: "/agenda", label: "Agenda", icon: Calendar, matchPrefix: ["/", "/agenda"] },
  { to: "/fluxos", label: "Fluxos", icon: Workflow, matchPrefix: ["/fluxos"] },
];

function AgendaLayout() {
  const { user, loading, signOut, isAnonymous } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: profile } = useProfile();

  // Mantém todas as queries da área /agenda em sincronia com o banco em tempo real.
  useGlobalRealtimeSync();

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">
        Carregando...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      {isAnonymous && (
        <div className="bg-primary/10 px-4 py-1.5 text-center text-[11px] font-semibold text-primary shadow-sm">
          👋 Modo visitante ativo — as alterações são salvas para você, mas crie uma conta para sincronizar entre dispositivos. 
          <Link to="/login" className="ml-2 rounded-md bg-primary px-2 py-0.5 text-primary-foreground hover:bg-primary/90 transition-colors">Entrar</Link>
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
