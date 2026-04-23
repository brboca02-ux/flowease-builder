import { useMemo } from "react";
import { FormatTabs, type FormatFilter } from "@/components/ui/format-tabs";
import { CategoryChips, type CategoryFilter } from "@/components/ui/category-chips";
import { CATEGORY_META, type ContentCategory, type Post, type PostType } from "@/lib/agenda-api";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type ModelosFilters = { format: FormatFilter; category: CategoryFilter };

export function ModelosNavigation({
  posts,
  filters,
  onFiltersChange,
  className,
}: {
  posts: Post[];
  filters: ModelosFilters;
  onFiltersChange: (filters: ModelosFilters) => void;
  className?: string;
}) {
  const { format: activeFormat, category: activeCategory } = filters;

  const formatCounts = useMemo(() => {
    const counts: Partial<Record<FormatFilter, number>> = { all: posts.length };
    (["feed", "reels", "carousel"] as PostType[]).forEach((type) => {
      counts[type] = posts.filter((p) => (p.post_type ?? "feed") === type).length;
    });
    return counts;
  }, [posts]);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<CategoryFilter, number>> = { all: posts.length };
    (Object.keys(CATEGORY_META) as ContentCategory[]).forEach((cat) => {
      counts[cat] = posts.filter((p) => (p.content_category ?? "educational") === cat).length;
    });
    return counts;
  }, [posts]);

  const filteredCount = useMemo(() => {
    return posts.filter((p) => {
      const fMatch = activeFormat === "all" || (p.post_type ?? "feed") === activeFormat;
      const cMatch = activeCategory === "all" || (p.content_category ?? "educational") === activeCategory;
      return fMatch && cMatch;
    }).length;
  }, [posts, activeFormat, activeCategory]);

  const formatLabel: Record<FormatFilter, string> = {
    all: "Todos",
    feed: "🖼️ Imagem",
    reels: "🎬 Reels",
    carousel: "🗂️ Carrossel",
    story: "📱 Story",
  };

  return (
    <div
      className={cn(
        "space-y-3 rounded-2xl border border-border bg-gradient-to-br from-card to-muted/30 p-3 shadow-sm sm:p-4",
        className,
      )}
    >
      {/* NÍVEL 1: FORMATO */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Formato
        </p>
        <FormatTabs
          activeFormat={activeFormat}
          formatCounts={formatCounts}
          onFormatChange={(format) => onFiltersChange({ format, category: activeCategory })}
        />
      </div>

      {/* NÍVEL 2: CATEGORIA */}
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          Categoria
        </p>
        <CategoryChips
          activeCategory={activeCategory}
          categoryCounts={categoryCounts}
          onCategoryChange={(category) => onFiltersChange({ format: activeFormat, category })}
        />
      </div>

      {/* RESULTADO + Badge dinâmico */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold tabular-nums text-foreground">{filteredCount}</span>
          <span className="text-sm text-muted-foreground">
            {filteredCount === 1 ? "post pendente" : "posts pendentes"}
          </span>
        </div>
        {(activeFormat !== "all" || activeCategory !== "all") && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeFormat !== "all" && (
              <Badge variant="secondary" className="text-[10px]">
                {formatLabel[activeFormat]}
              </Badge>
            )}
            {activeCategory !== "all" && activeCategory in CATEGORY_META && (
              <Badge
                className="text-[10px] text-white"
                style={{ background: CATEGORY_META[activeCategory as ContentCategory].color }}
              >
                {CATEGORY_META[activeCategory as ContentCategory].emoji}{" "}
                {CATEGORY_META[activeCategory as ContentCategory].label}
              </Badge>
            )}
            <button
              type="button"
              onClick={() => onFiltersChange({ format: "all", category: "all" })}
              className="text-[10px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              limpar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
