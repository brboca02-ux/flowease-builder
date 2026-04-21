import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { callServer } from "@/lib/agenda-api";
import { useQueryClient } from "@tanstack/react-query";
import { ymdInTz } from "@/lib/timezone";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weekStart: Date;
  tz: string;
}

export function GenerateWeekDialog({ open, onOpenChange, weekStart, tz }: Props) {
  const [topic, setTopic] = useState("");
  const [loading, setLoading] = useState(false);
  const qc = useQueryClient();

  async function generate() {
    if (!topic.trim()) {
      toast.error("Descreva o tema geral da semana");
      return;
    }
    setLoading(true);
    try {
      const res = await callServer<{ created: number }>({
        path: "/hooks/generate-week",
        body: {
          topic,
          weekStartYmd: ymdInTz(weekStart, tz),
          timezone: tz,
        },
      });
      toast.success(`${res.created} rascunhos criados — revise antes de agendar`);
      qc.invalidateQueries({ queryKey: ["posts"] });
      onOpenChange(false);
      setTopic("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>✨ Gerar Semana Estratégica</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            A IA criará 21 rascunhos (Seg–Dom × 08h/12h/18h) com tipos de conteúdo variados
            (educativo, engajamento, inspiracional). Você revisa cada um antes de agendar.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="topic">Tema geral da semana</Label>
            <Input
              id="topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder='Ex.: "Lançamento do curso de automação"'
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button onClick={generate} disabled={loading}>
              <Sparkles className="size-4" />
              {loading ? "Gerando..." : "Gerar 21 rascunhos"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
