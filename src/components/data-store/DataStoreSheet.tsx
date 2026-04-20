import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Database, Plus } from "lucide-react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

const ROWS = [
  {
    id: "001",
    titulo: "Lovable lança plataforma educacional de no-code",
    resumo: "Plataforma democratiza automação com cursos acessíveis...",
    status: "Publicado",
    data: "19/04 14:32",
  },
  {
    id: "002",
    titulo: "Make.com vs n8n: qual escolher em 2026?",
    resumo: "Comparativo detalhado entre os dois maiores players...",
    status: "Rascunho",
    data: "19/04 12:10",
  },
  {
    id: "003",
    titulo: "5 fluxos de IA que economizam 10h/semana",
    resumo: "Automações práticas para criadores de conteúdo...",
    status: "Publicado",
    data: "19/04 09:48",
  },
  {
    id: "004",
    titulo: "Como conectar OpenAI ao Buffer sem código",
    resumo: "Tutorial passo a passo com prompts otimizados...",
    status: "Agendado",
    data: "18/04 18:22",
  },
  {
    id: "005",
    titulo: "Instagram API: o guia 2026",
    resumo: "Tudo sobre Facebook App Review e tokens de longa duração...",
    status: "Erro",
    data: "18/04 15:05",
  },
  {
    id: "006",
    titulo: "Pinterest como fonte de tráfego SEO",
    resumo: "Estratégia de repostagem automatizada...",
    status: "Publicado",
    data: "18/04 11:00",
  },
  {
    id: "007",
    titulo: "GPT-4o-mini vs Claude Haiku: benchmark",
    resumo: "Custo, velocidade e qualidade de resumo de notícias...",
    status: "Rascunho",
    data: "17/04 22:14",
  },
  {
    id: "008",
    titulo: "Workflows visuais: o futuro do no-code",
    resumo: "Por que o paradigma de fluxo está vencendo...",
    status: "Publicado",
    data: "17/04 16:40",
  },
];

const STATUS_VARIANTS: Record<string, string> = {
  Publicado: "bg-emerald-100 text-emerald-800",
  Rascunho: "bg-amber-100 text-amber-800",
  Agendado: "bg-blue-100 text-blue-800",
  Erro: "bg-red-100 text-red-800",
};

export function DataStoreSheet({ open, onOpenChange }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto p-0 sm:!max-w-2xl md:!max-w-3xl"
      >
        <SheetHeader className="border-b p-6">
          <SheetTitle className="flex items-center gap-2 text-xl">
            <Database className="size-5 text-primary" /> Meus Dados
          </SheetTitle>
          <p className="text-sm text-muted-foreground">
            Mini banco de dados local. Os registros são criados pelos seus fluxos.
          </p>
        </SheetHeader>
        <div className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs text-muted-foreground">{ROWS.length} registros</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                toast.info("Adicionar registro", {
                  description: "Funcionalidade demo. Conecte um workflow para popular dados.",
                })
              }
            >
              <Plus className="size-4" /> Novo registro
            </Button>
          </div>
          <div className="rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14">ID</TableHead>
                  <TableHead>Título da Notícia</TableHead>
                  <TableHead>Resumo IA</TableHead>
                  <TableHead className="w-28">Status</TableHead>
                  <TableHead className="w-24">Data</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ROWS.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {r.id}
                    </TableCell>
                    <TableCell className="font-medium">{r.titulo}</TableCell>
                    <TableCell className="max-w-[260px] truncate text-xs text-muted-foreground">
                      {r.resumo}
                    </TableCell>
                    <TableCell>
                      <Badge className={`${STATUS_VARIANTS[r.status]} border-0`}>{r.status}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.data}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
