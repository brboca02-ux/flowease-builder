import { cn } from "@/lib/utils";
import { CATEGORY_META, type ContentCategory } from "@/lib/agenda-api";

export type CategoryFilter = ContentCategory | "all";

export function CategoryChips({
  activeCategory,
  categoryCounts,
  onCategoryChange,
  className,
}: {
  activeCategory: CategoryFilter;
  categoryCounts: Partial<Record<CategoryFilter, number>>;
  onCategoryChange: (cat: CategoryFilter) => void;
  className?: string;
}) {
  const categories: Array<{ id: CategoryFilter; label: string; emoji: string; color?: string }> = [
    { id: "all", label: "Todos", emoji: "📘" },
    ...(Object.keys(CATEGORY_META) as ContentCategory[]).map((c) => ({
      id: c as CategoryFilter,
      label: CATEGORY_META[c].label,
      emoji: CATEGORY_META[c].emoji,
      color: CATEGORY_META[c].color,
    })),
  ];

  return (
    <div className={cn("w-full", className)}>
      <div className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]">
        {categories.map(({ id, label, emoji, color }) => {
          const isActive = activeCategory === id;
          const count = categoryCounts[id] ?? 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onCategoryChange(id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-200 hover:scale-[1.03]",
                isActive
                  ? "border-transparent text-white shadow-md ring-2 ring-offset-1 ring-offset-background"
                  : "border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground",
              )}
              style={
                isActive
                  ? {
                      background: color ?? "hsl(var(--primary))",
                      // @ts-expect-error CSS var
                      "--tw-ring-color": color ?? "hsl(var(--primary))",
                    }
                  : undefined
              }
            >
              <span className="text-sm">{emoji}</span>
              <span>{label}</span>
              <span
                className={cn(
                  "ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  isActive ? "bg-white/25 text-white" : "bg-muted text-foreground/70",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
