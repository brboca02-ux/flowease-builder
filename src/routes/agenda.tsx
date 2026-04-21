import { createFileRoute, Outlet, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/agenda-api";
import { Button } from "@/components/ui/button";
import { Calendar, LayoutDashboard, FileText, Settings, Activity, LogOut } from "lucide-react";

export const Route = createFileRoute("/agenda")({
  head: () => ({
    meta: [
      { title: "Agenda Instagram — AutoFlow Academy" },
      {
        name: "description",
        content: "Calendário semanal para criar, agendar e publicar posts do Instagram via Buffer.",
      },
      { property: "og:title", content: "Agenda Instagram — AutoFlow Academy" },
      {
        property: "og:description",
        content: "Calendário semanal para criar, agendar e publicar posts do Instagram via Buffer.",
      },
    ],
  }),
  component: AgendaLayout,
});

function AgendaLayout() {
  const { user, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const { data: profile } = useProfile();

  useEffect(() => {
    if (!loading && !user) {
      void navigate({ to: "/login" });
    }
  }, [user, loading, navigate]);

  if (loading || !user) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">
        Carregando...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      {/* Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2">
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
          <span className="text-muted-foreground">/</span>
          <h1 className="text-sm font-semibold">Agenda Instagram</h1>
        </div>
        <div className="flex items-center gap-2">
          {profile && !profile.buffer_connected && (
            <span className="hidden rounded-full bg-yellow-500/15 px-2 py-1 text-[11px] font-medium text-yellow-700 md:inline">
              Buffer não conectado
            </span>
          )}
          <span className="hidden text-xs text-muted-foreground md:inline">{user.email}</span>
          <Button variant="ghost" size="sm" onClick={() => void signOut()} title="Sair">
            <LogOut className="size-4" />
          </Button>
        </div>
      </header>

      {/* Tab nav */}
      <nav className="flex shrink-0 items-center gap-1 border-b border-border bg-card px-4">
        <TabLink to="/agenda" icon={Calendar} label="Calendário" exact />
        <TabLink to="/agenda/hoje" icon={LayoutDashboard} label="Hoje" />
        <TabLink to="/agenda/templates" icon={FileText} label="Templates" />
        <TabLink to="/agenda/health" icon={Activity} label="Saúde" />
        <TabLink to="/agenda/settings" icon={Settings} label="Ajustes" />
      </nav>

      <main className="flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}

function TabLink({
  to,
  icon: Icon,
  label,
  exact,
}: {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  exact?: boolean;
}) {
  return (
    <Link
      to={to}
      activeOptions={{ exact: exact ?? false }}
      className="group flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground data-[status=active]:border-primary data-[status=active]:text-primary"
    >
      {({ isActive }) => (
        <span
          data-status={isActive ? "active" : ""}
          className="flex items-center gap-1.5 border-b-2 border-transparent py-1 -my-1 data-[status=active]:border-primary data-[status=active]:text-primary"
        >
          <Icon className="size-3.5" />
          {label}
        </span>
      )}
    </Link>
  );
}
