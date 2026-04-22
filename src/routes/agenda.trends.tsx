import { createFileRoute } from "@tanstack/react-router";
import { TrendHub } from "@/components/agenda/TrendHub";

export const Route = createFileRoute("/agenda/trends")({
  head: () => ({
    meta: [
      { title: "Trend Hub — Tendências em alta para o seu nicho" },
      {
        name: "description",
        content:
          "Notícias de hype capturadas em portais de elite, classificadas por potencial viral e prontas para virar post.",
      },
    ],
  }),
  component: TrendHub,
});
