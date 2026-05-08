import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AceleraIAPanel } from "@/components/acelera/AceleraIAPanel";
import { FlowEasePlusPanel } from "@/components/acelera/plus/FlowEasePlusPanel";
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
       { title: "Motor de Conteúdo Estratégico" },
       {
         name: "description",
         content:
           "Transforme sinais de presença digital em conteúdo estratégico. Detecte oportunidades, valide rascunhos e gere criativos únicos de alta efetividade.",
       },
       { property: "og:title", content: "Motor de Conteúdo Estratégico" },
       {
         property: "og:description",
         content:
           "Pipeline completo: sinais → rascunho → validação → 1 criativo → post pronto com CTA contextual.",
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
           ? "Limite de processamento de IA atingido. Continue editando manualmente."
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
  return (
     <div className="flex flex-col gap-8 pb-12">
       <AceleraIAPanel initialTab={tab} initialDraftId={draftId} />
       <div className="border-t pt-8 px-4">
         <div className="mx-auto max-w-6xl">
           <div className="mb-4">
             <h2 className="text-lg font-bold">Recursos Avançados</h2>
             <p className="text-sm text-muted-foreground">Potencialize sua estratégia com o FlowEase Plus</p>
           </div>
           <FlowEasePlusPanel />
         </div>
       </div>
     </div>
  );
}

