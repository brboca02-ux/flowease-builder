import { createFileRoute } from "@tanstack/react-router";
import { MakeIntegrationForm } from "@/components/agenda/MakeIntegrationForm";

export const Route = createFileRoute("/agenda/setup-make")({
  head: () => ({
    meta: [
      { title: "Integração Make.com — Agenda Instagram" },
      {
        name: "description",
        content:
          "Formulário visual para conectar o auto-pilot ao Make.com com HMAC SHA-256.",
      },
    ],
  }),
  component: MakeIntegrationForm,
});
