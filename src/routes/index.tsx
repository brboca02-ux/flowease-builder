import { createFileRoute } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { AgendaPlanner } from "@/components/agenda/AgendaPlanner";

const now = new Date();

const agendaSearchSchema = z.object({
  view: fallback(z.enum(["month", "week"]), "month").default("month"),
  month: fallback(z.number().int().min(0).max(11), now.getMonth()).default(now.getMonth()),
  year: fallback(z.number().int().min(2024).max(2030), now.getFullYear()).default(
    now.getFullYear(),
  ),
  status: fallback(
    z.enum(["all", "draft", "scheduled", "posted", "error"]),
    "all",
  ).default("all"),
});

export const Route = createFileRoute("/")({
  validateSearch: zodValidator(agendaSearchSchema),
  head: () => ({
    meta: [
      { title: "Agenda — AutoFlow Academy" },
      {
        name: "description",
        content:
          "Calendário visual mensal para criar, agendar e publicar posts no Instagram.",
      },
      { property: "og:title", content: "Agenda — AutoFlow Academy" },
      {
        property: "og:description",
        content:
          "Calendário visual mensal para criar, agendar e publicar posts no Instagram.",
      },
    ],
  }),
  component: AgendaHome,
});

function AgendaHome() {
  return (
    <div className="flex h-screen flex-col bg-background">
      <TopBar />
      <main className="flex-1 overflow-hidden">
        <AgendaPlanner />
      </main>
    </div>
  );
}

function TopBar() {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4">
      <div className="flex items-center gap-3">
        <div
          className="grid size-8 place-items-center rounded-lg text-white shadow-sm"
          style={{
            background:
              "linear-gradient(135deg, var(--brand-buffer) 0%, var(--brand-instagram) 100%)",
          }}
        >
          <span className="text-sm font-black">⚡</span>
        </div>
        <span className="text-base font-bold">AutoFlow</span>
      </div>
      <nav className="flex items-center gap-1 rounded-full border border-border bg-background p-1">
        <a
          href="/"
          className="rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
        >
          📅 Agenda
        </a>
        <a
          href="/fluxos"
          className="rounded-full px-4 py-1.5 text-xs font-semibold text-muted-foreground transition hover:text-foreground"
        >
          🔀 Fluxos
        </a>
      </nav>
    </header>
  );
}
