import { createFileRoute, Link } from "@tanstack/react-router";
import { Inbox } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";

export const Route = createFileRoute("/agenda")({
  // All /agenda routes are now accessible for viewing by anyone (Anonymous/Visitors or Incomplete users)
  // AuthProvider ensures anonymous login if no session is present.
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

function AgendaLayout() {
  return <MainLayout />;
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
