import { Sparkles, LayoutTemplate, Palette, CalendarRange, TrendingUp } from "lucide-react";
import { PlusFeatureCard } from "./PlusFeatureCard";
import { OneClickTenPostsEntry } from "./OneClickTenPostsEntry";

export function FlowEasePlusPanel() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 pt-4 md:px-8">
      <div className="rounded-lg border bg-gradient-to-br from-primary/5 to-transparent p-4 md:p-5">
        <div className="mb-4 flex items-start gap-3">
          <div className="rounded-lg bg-primary/10 p-2">
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight md:text-xl">FlowEase Plus</h2>
            <p className="text-xs text-muted-foreground md:text-sm">
              Recursos avançados para acelerar criação, marca e distribuição de conteúdo.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <OneClickTenPostsEntry />
          <PlusFeatureCard
            icon={LayoutTemplate}
            title="Templates Estratégicos"
            description="Modelos de autoridade, venda, educação e posicionamento."
            status="Em breve"
          />
          <PlusFeatureCard
            icon={Palette}
            title="Studio de Marca"
            description="Configure tom, nicho, estilo visual e identidade da marca."
            status="Em breve"
          />
          <PlusFeatureCard
            icon={CalendarRange}
            title="Calendário Inteligente"
            description="Organize, reagende e distribua conteúdos com mais clareza."
            status="Em breve"
          />
          <PlusFeatureCard
            icon={TrendingUp}
            title="Trend Engine"
            description="Transforme tendências em conteúdos alinhados ao DNA da marca."
            status="Em breve"
          />
        </div>
      </div>
    </section>
  );
}