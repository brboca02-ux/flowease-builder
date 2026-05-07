import React, { useState, useEffect, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
 import { Dna, RefreshCw, Zap, Award, Download, Upload, FileText, History, ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
 import { dnaEngine, DNALogEntry } from "@/lib/dna-engine";
 import { useTrends } from "@/lib/agenda-api";
import { loadLibrary, EditorialDNA, DEFAULT_DNA } from "@/lib/objective-engine";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";

export const EditorialDNAPanel = () => {
  const { user } = useAuth();
  const [dna, setDna] = useState<EditorialDNA>(DEFAULT_DNA);
  const [logs, setLogs] = useState<DNALogEntry[]>([]);
   const [loading, setLoading] = useState(false);
   const { vitrine, news } = useTrends();
  const [showLogs, setShowLogs] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchData = async () => {
    if (!user) return;
    try {
      const [dnaData, logsData] = await Promise.all([
        dnaEngine.getDNA(user.id),
        dnaEngine.getEvolutionLogs(user.id),
      ]);
      setDna(dnaData);
      setLogs(logsData);
    } catch (err) {
      console.error("Erro ao buscar dados do DNA:", err);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSync = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const library = loadLibrary();
      if (library.length === 0) {
        toast.error("Biblioteca Vazia", {
          description: "Salve alguns posts de alta performance para treinar seu DNA.",
        });
        return;
      }
      const updated = await dnaEngine.learnFromPerformance(user.id, library);
      setDna(updated);
      await fetchData();
      toast.success("DNA Evoluído!", {
        description: "Acelera IA aprendeu novos padrões do seu estilo editorial.",
      });
    } catch {
      toast.error("Erro na Sincronização");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    dnaEngine.exportDNA(dna);
    toast.success("DNA exportado", { description: "Arquivo .json salvo no seu dispositivo." });
  };

  const handleTemplate = () => {
    dnaEngine.downloadTemplate();
    toast.success("Modelo baixado", { description: "Preencha o arquivo e importe de volta." });
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setPendingFile(f);
    e.target.value = "";
  };

  const confirmImport = async () => {
    if (!user || !pendingFile) return;
    setLoading(true);
    try {
      const { dna: imported, warnings } = await dnaEngine.importDNA(user.id, pendingFile);
      setDna(imported);
      await fetchData();
      toast.success("DNA importado", {
        description: warnings.length ? warnings.join(" ") : "Estilo editorial aplicado com sucesso.",
      });
    } catch (err: any) {
      toast.error("Falha ao importar", { description: err?.message || "Arquivo inválido." });
    } finally {
      setPendingFile(null);
      setLoading(false);
    }
  };

   const handleTrendSync = async () => {
     if (!user) return;
     setLoading(true);
     try {
       const trends = vitrine.data || [];
       const viralNews = news.data || [];
       
       if (trends.length === 0 && viralNews.length === 0) {
         toast.error("Nenhuma tendência capturada", {
           description: "Aguarde a próxima coleta do Trend Engine.",
         });
         return;
       }
 
       const updated = await dnaEngine.syncTrends(user.id, trends, viralNews);
       setDna(updated);
       await fetchData();
       toast.success("DNA Sincronizado!", {
         description: "Tendências e virais emergentes foram injetados no seu DNA.",
         icon: <TrendingUp className="size-4 text-emerald-400" />,
       });
     } catch (err) {
       console.error("Erro na Sincronização de Tendências:", err);
       toast.error("Erro na Sincronização");
     } finally {
       setLoading(false);
     }
   };
 
  return (
    <Card className="p-4 bg-zinc-900/50 border-zinc-800 backdrop-blur-sm">
      <div className="flex items-center justify-between mb-4 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-2 rounded-full bg-emerald-500/10 text-emerald-500 shrink-0">
            <Dna className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-100">DNA Editorial</h3>
            <p className="text-xs text-zinc-500">Consistência Evolutiva</p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleTemplate}
            title="Baixar modelo preenchível"
            className="h-8 w-8 text-zinc-400 hover:text-white"
          >
            <FileText className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleExport}
            title="Exportar meu DNA"
            className="h-8 w-8 text-zinc-400 hover:text-white"
          >
            <Download className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            title="Importar DNA de arquivo"
            className="h-8 w-8 text-zinc-400 hover:text-white"
          >
            <Upload className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowLogs((s) => !s)}
            title="Histórico de evolução"
            className="h-8 w-8 text-zinc-400 hover:text-white"
          >
            <History className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
             onClick={handleTrendSync}
             disabled={loading}
             className="text-zinc-400 hover:text-amber-400"
             title="Sincronizar com tendências do mercado"
           >
             <TrendingUp className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
             Trends
           </Button>
           <Button
             variant="ghost"
             size="sm"
            onClick={handleSync}
            disabled={loading}
            className="text-zinc-400 hover:text-white"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Sincronizar
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleFilePick}
        />
      </div>

      <div className="space-y-4">
        <div className="space-y-1">
          <div className="flex justify-between text-xs mb-1">
            <span className="text-zinc-400">Score de Evolução</span>
            <span className="text-emerald-400 font-bold">{dna.evolution_score}%</span>
          </div>
          <Progress value={dna.evolution_score} className="h-1.5 bg-zinc-800" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
            <div className="flex items-center gap-2 mb-1">
              <Zap className="w-3 h-3 text-amber-400" />
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">Objetivo Foco</span>
            </div>
            <p className="text-xs font-semibold text-zinc-200 capitalize">
              {dna.dominant_objective || "Nenhum"}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
            <div className="flex items-center gap-2 mb-1">
              <Award className="w-3 h-3 text-emerald-400" />
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-medium">Intensidade Média</span>
            </div>
            <p className="text-xs font-semibold text-zinc-200">
              {dna.avg_intensity.toFixed(1)} / 3.0
            </p>
          </div>
        </div>

        {dna.style_keywords.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {dna.style_keywords.slice(0, 5).map((kw, i) => (
              <Badge key={i} variant="secondary" className="bg-zinc-800 text-[10px] border-zinc-700 text-zinc-400 py-0 px-2">
                {kw}
              </Badge>
            ))}
          </div>
        )}

        {showLogs && logs.length > 0 && (
          <div className="mt-4 pt-4 border-t border-zinc-800">
            <h4 className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mb-3 flex items-center gap-2">
              <History className="w-3 h-3" />
              Log de Evolução Editorial
            </h4>
            <ScrollArea className="h-[200px] pr-4">
              <div className="space-y-4">
                {logs.map((log) => (
                  <div key={log.id} className="p-3 rounded-lg bg-zinc-950/50 border border-zinc-800 space-y-2">
                    <div className="flex justify-between items-start">
                      <span className="text-[10px] text-zinc-500">
                        {new Date(log.created_at).toLocaleDateString()}{" "}
                        {new Date(log.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <Badge variant="outline" className="text-[9px] border-emerald-500/20 text-emerald-400 bg-emerald-500/5">
                        Evolução
                      </Badge>
                    </div>
                    <p className="text-[11px] text-zinc-300 font-medium">{log.changes.delta}</p>
                    <ul className="space-y-1">
                      {log.changes.reinforced.map((r, i) => (
                        <li key={`r-${i}`} className="text-[10px] text-zinc-400 flex items-center gap-1.5">
                          <ArrowUpRight className="w-2.5 h-2.5 text-emerald-500" />
                          {r}
                        </li>
                      ))}
                      {log.changes.penalized.map((p, i) => (
                        <li key={`p-${i}`} className="text-[10px] text-zinc-400 flex items-center gap-1.5">
                          <TrendingDown className="w-2.5 h-2.5 text-rose-500" />
                          {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}
      </div>

      <AlertDialog open={!!pendingFile} onOpenChange={(o) => !o && setPendingFile(null)}>
        <AlertDialogContent className="bg-zinc-950 border-zinc-800">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-zinc-100">Importar DNA Editorial?</AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400">
              Seu DNA atual será substituído pelo conteúdo de <span className="text-zinc-200 font-medium">{pendingFile?.name}</span>.
              O histórico de evolução é preservado e uma nova entrada será registrada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-zinc-900 border-zinc-800 text-zinc-300">Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmImport} className="bg-emerald-600 hover:bg-emerald-500">
              Importar e substituir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};