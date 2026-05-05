 import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
 import { useEffect, useState } from "react";
import { TrendingUp, Link as LinkIcon, Radio, Zap } from "lucide-react";
import { TrendHub } from "@/components/agenda/TrendHub";
import { TrendScraper } from "@/components/agenda/TrendScraper";
import { ViralNewsPanel } from "@/components/agenda/ViralNewsPanel";
import { TrendSignalGrid } from "@/components/agenda/TrendSignalGrid";
import { ProfileProgressCard } from "@/components/profile/ProfileProgressCard";
import { cn } from "@/lib/utils";

 type Tab = "scraper" | "vitrine" | "viral";
 
 interface TrendsSearch {
   tab?: Tab;
 }

function TrendsPage() {
   const { tab: urlTab } = useSearch({ from: "/agenda/trends" }) as TrendsSearch;
   const navigate = useNavigate();
   const [tab, setTab] = useState<Tab>(urlTab || "scraper");
 
   useEffect(() => {
     if (urlTab && urlTab !== tab) {
       setTab(urlTab);
     }
   }, [urlTab]);
 
   const handleTabChange = (newTab: Tab) => {
     setTab(newTab);
     navigate({
       to: "/agenda/trends",
       search: { tab: newTab } as any,
       replace: true
     });
   };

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
         {[
           { id: "scraper", label: "Analisar Site / URL", icon: LinkIcon },
           { id: "viral", label: "Oportunidades Rápidas", icon: Zap },
           { id: "vitrine", label: "Sinais Automáticos", icon: Radio },
         ].map((t) => (
           <button
             key={t.id}
             type="button"
             onClick={() => handleTabChange(t.id as Tab)}
             className={cn(
               "flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors",
               tab === t.id
                 ? "bg-primary text-primary-foreground"
                 : "text-muted-foreground hover:bg-muted",
             )}
           >
             <t.icon className={cn("size-3.5", t.id === "viral" && tab === "viral" ? "fill-primary-foreground" : "fill-none")} />
             {t.label}
           </button>
         ))}
      </div>

      {tab === "scraper" && <TrendScraper />}
      {tab === "viral" && <ViralNewsPanel />}
      {tab === "vitrine" && <TrendHub />}
    </div>
  );
}

 export const Route = createFileRoute("/agenda/trends")({
   validateSearch: (search: Record<string, unknown>): TrendsSearch => {
     return {
       tab: (search.tab as Tab) || "scraper",
     };
   },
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