import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { TrendingUp, Link as LinkIcon, Radio, Zap } from "lucide-react";
import { TrendHub } from "@/components/agenda/TrendHub";
import { TrendScraper } from "@/components/agenda/TrendScraper";
import { ViralNewsPanel } from "@/components/agenda/ViralNewsPanel";
import { TrendSignalGrid } from "@/components/agenda/TrendSignalGrid";
import { ProfileProgressCard } from "@/components/profile/ProfileProgressCard";
import { cn } from "@/lib/utils";

type Tab = "scraper" | "vitrine" | "viral";

function TrendsPage() {
  const [tab, setTab] = useState<Tab>("scraper");

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6">
      <header className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <TrendingUp className="size-6 text-primary" />
          Sinais de Presença Digital
        </h1>
        <p className="text-sm text-muted-foreground">
          Detecte oportunidades de presença digital: sites frágeis, redes desorganizadas, identidade fraca. Cole uma URL ou explore sinais capturados automaticamente.
        </p>
        </div>
        <ProfileProgressCard compact className="md:max-w-xs shrink-0" />
      </header>

      <TrendSignalGrid />

      <div className="flex gap-1 rounded-md border border-input p-1 w-fit">
        <button
          type="button"
          onClick={() => setTab("scraper")}
          className={cn(
            "flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors",
            tab === "scraper"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          <LinkIcon className="size-3.5" /> Analisar Site / URL
        </button>
        <button
          type="button"
          onClick={() => setTab("viral")}
          className={cn(
            "flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors",
            tab === "viral"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          <Zap className={cn("size-3.5", tab === "viral" ? "fill-primary-foreground" : "fill-none")} /> Oportunidades Rápidas
        </button>
        <button
          type="button"
          onClick={() => setTab("vitrine")}
          className={cn(
            "flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors",
            tab === "vitrine"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          <Radio className="size-3.5" /> Sinais Automáticos
        </button>
      </div>

      {tab === "scraper" && <TrendScraper />}
      {tab === "viral" && <ViralNewsPanel />}
      {tab === "vitrine" && <TrendHub />}
    </div>
  );
}

export const Route = createFileRoute("/agenda/trends")({
  head: () => ({
    meta: [
      { title: "Sinais de Presença Digital — Infinda Digital" },
      {
        name: "description",
        content:
          "Detecte oportunidades de presença digital para seus clientes. Analise sites, explore sinais automáticos e transforme em conteúdo estratégico.",
      },
    ],
  }),
  component: TrendsPage,
});