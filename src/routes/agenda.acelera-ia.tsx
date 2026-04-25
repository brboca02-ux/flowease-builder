import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AceleraIAPanel } from "@/components/acelera/AceleraIAPanel";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";
import { z } from "zod";

const aceleraSearchSchema = z.object({
  tab: z.string().optional(),
  draftId: z.string().optional(),
});

export const Route = createFileRoute("/agenda/acelera-ia")({
  validateSearch: (search) => aceleraSearchSchema.parse(search),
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
  errorComponent: ({ error, reset }) => {
    const router = useRouter();
    const msg = error?.message ?? "Erro inesperado.";
    const friendly =
      msg.includes("429") || msg.toLowerCase().includes("rate")
        ? "A IA está com limite temporário. Continue editando manualmente — seu progresso está salvo."
        : msg.includes("402")
          ? "Provedor de IA indisponível por crédito. Continue editando manualmente."
          : "Algo deu errado, mas seu trabalho está salvo. Tente novamente.";
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center">
        <AlertTriangle className="size-10 text-amber-500" />
        <h2 className="text-lg font-semibold">Continuamos com você</h2>
        <p className="max-w-md text-sm text-muted-foreground">{friendly}</p>
        <Button
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Tentar novamente
        </Button>
      </div>
    );
  },
});

function AceleraRoute() {
  const { tab, draftId } = Route.useSearch();
  return <AceleraIAPanel initialTab={tab} initialDraftId={draftId} />;
}

