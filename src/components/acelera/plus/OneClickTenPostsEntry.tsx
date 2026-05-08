import { useState } from "react";
import { Zap } from "lucide-react";
import { PlusFeatureCard } from "./PlusFeatureCard";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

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
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Em preparação</DialogTitle>
            <DialogDescription>
              Este recurso será liberado na próxima rodada. Por enquanto, esta é apenas a entrada
              visual — nenhuma geração é executada agora.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setOpen(false)}>Entendi</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}