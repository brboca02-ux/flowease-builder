import { createFileRoute } from "@tanstack/react-router";
import { AceleraIAPanel } from "@/components/acelera/AceleraIAPanel";

export const Route = createFileRoute("/agenda/acelera-ia")({
  head: () => ({
    meta: [
      { title: "Acelera IA — Geração de Criativos em Lote | AutoFlow Academy" },
      {
        name: "description",
        content:
          "Gere dezenas de criativos publicitários em lote com identidade visual consistente, usando IA multimodal e variações controladas.",
      },
      { property: "og:title", content: "Acelera IA — Geração de Criativos em Lote" },
      {
        property: "og:description",
        content:
          "Pipeline com concorrência controlada, preview de prompt, fallback realtime e UX premium.",
      },
    ],
  }),
  component: AceleraRoute,
});

function AceleraRoute() {
  return <AceleraIAPanel />;
}
