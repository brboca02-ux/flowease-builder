import { useState } from "react";
import { Zap } from "lucide-react";
import { PlusFeatureCard } from "./PlusFeatureCard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function OneClickTenPostsEntry() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PlusFeatureCard
        icon={Zap}
        title="1 Clique = 10 Posts"
        description="Informe um tema e gere um lote de conteúdos prontos para revisar."
        status="Próxima implementação"
        active
        onClick={() => setOpen(true)}
      />
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Em preparação</AlertDialogTitle>
            <AlertDialogDescription>
              Este recurso será liberado na próxima rodada. Por enquanto, esta é apenas a entrada
              visual — nenhuma geração é executada agora.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setOpen(false)}>Entendi</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}