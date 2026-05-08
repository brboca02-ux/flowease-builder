 import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
 import { useEffect, useState } from "react";
 import { Lightbulb, Link as LinkIcon, Radio, Zap, Search, Globe, Sparkles, ChevronDown, Activity } from "lucide-react";
 import { Button } from "@/components/ui/button";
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
           <Lightbulb className="size-6 text-primary" />
           Ideias de Conteúdo
         </h1>
         <p className="text-sm text-muted-foreground">
           Encontre inspiração e oportunidades para seus próximos posts.
         </p>
        </div>
        <ProfileProgressCard compact className="md:max-w-xs shrink-0" />
      </header>

       <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
         <Button variant="outline" className="h-auto py-4 flex flex-col gap-2 items-start text-left bg-card" onClick={() => handleTabChange("viral")}>
           <div className="flex items-center gap-2 text-primary">
             <Search className="size-4" />
             <span className="font-bold">Buscar ideia</span>
           </div>
           <p className="text-xs text-muted-foreground">Encontre o que está em alta no momento.</p>
         </Button>
         <Button variant="outline" className="h-auto py-4 flex flex-col gap-2 items-start text-left bg-card" onClick={() => handleTabChange("scraper")}>
           <div className="flex items-center gap-2 text-primary">
             <Globe className="size-4" />
             <span className="font-bold">Analisar site/perfil</span>
           </div>
           <p className="text-xs text-muted-foreground">Transforme links em rascunhos de posts.</p>
         </Button>
         <Button variant="outline" className="h-auto py-4 flex flex-col gap-2 items-start text-left bg-card" onClick={() => navigate({ to: "/agenda/acelera-ia" })}>
           <div className="flex items-center gap-2 text-primary">
             <Sparkles className="size-4" />
             <span className="font-bold">Gerar conteúdo</span>
           </div>
           <p className="text-xs text-muted-foreground">Crie posts a partir de um tema livre.</p>
         </Button>
       </div>
 
       <div className="pt-4">
         <div className="flex items-center justify-between mb-4">
           <h2 className="text-lg font-semibold">Explorar Fontes</h2>
           <div className="flex gap-1 rounded-md border border-input p-1 w-fit">
             {[
               { id: "scraper", label: "Scraper", icon: LinkIcon },
               { id: "viral", label: "Oportunidades", icon: Zap },
               { id: "vitrine", label: "Sinais", icon: Radio },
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
         </div>
 
         {tab === "scraper" && <TrendScraper />}
         {tab === "viral" && <ViralNewsPanel />}
         {tab === "vitrine" && <TrendHub />}
       </div>
 
       <details className="group border rounded-lg bg-muted/30">
         <summary className="flex items-center justify-between p-4 cursor-pointer list-none">
           <span className="text-sm font-medium flex items-center gap-2">
             <Activity className="size-4 text-muted-foreground" />
             Sinais Técnicos e Monitoramento
           </span>
           <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
         </summary>
         <div className="p-4 pt-0 space-y-4">
           <TrendSignalGrid />
         </div>
       </details>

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
      { title: "Ideias de Conteúdo — FlowEase" },
      {
        name: "description",
        content:
          "Encontre inspiração e oportunidades para seus próximos posts. Analise sites, explore sinais e gere conteúdo estratégico.",
      },
    ],
  }),
  component: TrendsPage,
});