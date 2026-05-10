import { useMemo } from "react";
import { motion } from "framer-motion";
import { Lock, Unlock } from "lucide-react";
import { CATEGORY_META, type ContentCategory } from "@/lib/agenda-api";
import { cn } from "@/lib/utils";

const CATS: ContentCategory[] = ["educational", "engagement", "inspirational", "sales"];

export interface MixValues {
  educational: number;
  engagement: number;
  inspirational: number;
  sales: number;
}

interface Props {
  values: MixValues;
  locked: ContentCategory[];
  onChange: (values: MixValues, locked: ContentCategory[]) => void;
}

export function ContentMixSlider({ values, locked, onChange }: Props) {
  const total = values.educational + values.engagement + values.inspirational + values.sales;
  const isOk = total === 100;

  const order = useMemo(() => CATS, []);

  function toggleLock(cat: ContentCategory) {
    if (locked.includes(cat)) {
      onChange(values, locked.filter((c) => c !== cat));
    } else {
      if (locked.length >= 3) return; // max 3 locked
      onChange(values, [...locked, cat]);
    }
  }

  function setSliderValue(cat: ContentCategory, newValue: number) {
    const oldValue = values[cat];
    let delta = newValue - oldValue;
    if (delta === 0) return;
    if (locked.includes(cat)) return;

    const unlocked = order.filter((c) => c !== cat && !locked.includes(c));
    if (unlocked.length === 0) return;

    const next: MixValues = { ...values, [cat]: Math.max(0, Math.min(100, newValue)) };
    delta = next[cat] - oldValue;

    const totalUnlocked = unlocked.reduce((s, c) => s + values[c], 0);
    if (totalUnlocked === 0 && delta > 0) {
      // can't take from anywhere
      next[cat] = oldValue;
      return;
    }

    // distribute -delta proportionally (priority reverse: largest first to avoid going negative)
    const sorted = [...unlocked].sort((a, b) => values[b] - values[a]);
    let remaining = delta;
    for (const c of sorted) {
      if (totalUnlocked <= 0) break;
      const proportion = values[c] / totalUnlocked;
      const take = Math.round(delta * proportion);
      next[c] = Math.max(0, values[c] - take);
      remaining -= (values[c] - next[c]);
    }
    // residual rounding correction → biggest unlocked
    const sum = next.educational + next.engagement + next.inspirational + next.sales;
    const diff = 100 - sum;
    if (diff !== 0) {
      const biggest = sorted[0];
      if (biggest) next[biggest] = Math.max(0, Math.min(100, next[biggest] + diff));
    }

    onChange(next, locked);
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2.5" role="group" aria-label="Mix de categorias de conteúdo">
        {order.map((cat) => {
          const meta = CATEGORY_META[cat];
          const isLocked = locked.includes(cat);
          const value = values[cat];
          const sliderId = `mix-slider-${cat}`;
          const labelText = `${meta.label}: ${value} por cento${isLocked ? ", travado" : ""}`;
          return (
            <div key={cat} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <span style={{ color: meta.color }} aria-hidden="true">●</span>
                  <label htmlFor={sliderId} className="font-medium">
                    {meta.label}
                  </label>
                  <button
                    type="button"
                    onClick={() => toggleLock(cat)}
                    title={isLocked ? "Travado — clique para destravar" : "Travar"}
                    aria-label={isLocked ? `Destravar ${meta.label}` : `Travar ${meta.label}`}
                    aria-pressed={isLocked}
                    className={cn("rounded p-0.5 transition-colors", isLocked ? "text-foreground" : "text-muted-foreground/50 hover:text-foreground")}
                  >
                    {isLocked ? <Lock className="size-3" /> : <Unlock className="size-3" />}
                  </button>
                </div>
                <span className="font-mono tabular-nums" style={{ color: meta.color }}>{value}%</span>
              </div>
              <input
                id={sliderId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={value}
                disabled={isLocked}
                onChange={(e) => setSliderValue(cat, parseInt(e.target.value, 10))}
                className="w-full"
                style={{ accentColor: meta.color }}
                aria-label={labelText}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={value}
                aria-valuetext={`${value} por cento`}
              />
            </div>
          );
        })}
      </div>

      {/* Animated stacked bar */}
      <div className="overflow-hidden rounded-md border border-border">
        <div className="flex h-3 w-full">
          {order.map((cat) => {
            const meta = CATEGORY_META[cat];
            const v = values[cat];
            return (
              <motion.div
                key={cat}
                layout
                initial={false}
                animate={{ width: `${v}%` }}
                transition={{ type: "spring", stiffness: 280, damping: 28 }}
                style={{ background: meta.color }}
                title={`${meta.label}: ${v}%`}
              />
            );
          })}
        </div>
      </div>

      <div className={cn("text-right text-xs font-medium tabular-nums", isOk ? "text-emerald-600" : "text-destructive")}>
        Total: {total}% {isOk ? "✓" : "— ajuste para 100%"}
      </div>
    </div>
  );
}
