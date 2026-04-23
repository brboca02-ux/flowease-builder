import { cn } from "@/lib/utils";
import type { PostType } from "@/lib/agenda-api";

export type FormatFilter = PostType | "all";

const FORMATS: Array<{ id: FormatFilter; icon: string; label: string }> = [
  { id: "all", icon: "📊", label: "Todos" },
  { id: "feed", icon: "🖼️", label: "Imagem" },
  { id: "reels", icon: "🎬", label: "Reels" },
  { id: "carousel", icon: "🗂️", label: "Carrossel" },
];

export function FormatTabs({
  activeFormat,
  formatCounts,
  onFormatChange,
}: {
  activeFormat: FormatFilter;
  formatCounts: Partial<Record<FormatFilter, number>>;
  onFormatChange: (format: FormatFilter) => void;
}) {
  return (
    <div className="w-full">
      <div className="flex border-b border-border">
        {FORMATS.map(({ id, icon, label }) => {
          const isActive = activeFormat === id;
          const count = formatCounts[id] ?? 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onFormatChange(id)}
              className={cn(
                "group relative flex-1 px-3 py-3 text-sm font-medium transition-all duration-200",
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="flex items-center justify-center gap-2">
                <span className="text-base">{icon}</span>
                <span>{label}</span>
                <span
                  className={cn(
                    "ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground group-hover:bg-accent",
                  )}
                >
                  {count}
                </span>
              </span>
              {/* underline animado */}
              <span
                className={cn(
                  "absolute inset-x-0 -bottom-px h-0.5 origin-center bg-primary transition-transform duration-300 ease-out",
                  isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-50",
                )}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
