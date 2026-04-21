import { useState } from "react";
import { useHashtagPerformance } from "@/lib/agenda-api";
import { X } from "lucide-react";

interface Props {
  value: string[];
  onChange: (next: string[]) => void;
}

function normalize(t: string): string {
  const trimmed = t.trim().replace(/^#+/, "");
  return trimmed ? `#${trimmed.toLowerCase()}` : "";
}

export function HashtagsInput({ value, onChange }: Props) {
  const [input, setInput] = useState("");
  const { data: perf = [] } = useHashtagPerformance();

  function add(raw: string) {
    const tags = raw.split(/[\s,]+/).map(normalize).filter(Boolean);
    const dedup = Array.from(new Set([...value, ...tags]));
    onChange(dedup);
  }

  function remove(t: string) {
    onChange(value.filter((x) => x !== t));
  }

  function badgeFor(tag: string): string {
    const p = perf.find((h) => `#${h.hashtag.toLowerCase().replace(/^#/, "")}` === tag);
    if (!p || !p.last_used_at) return "";
    const days = (Date.now() - new Date(p.last_used_at).getTime()) / 86400000;
    if (days < 3) return "⛔";
    if (days > 14) return "⏸️";
    if (p.avg_post_score && Number(p.avg_post_score) >= 70) return "⭐";
    return "";
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1 rounded-md border border-input p-2">
        {value.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs"
          >
            {badgeFor(t)} {t}
            <button type="button" onClick={() => remove(t)} className="hover:text-destructive">
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " " || e.key === ",") {
              e.preventDefault();
              if (input.trim()) {
                add(input);
                setInput("");
              }
            } else if (e.key === "Backspace" && !input && value.length) {
              remove(value[value.length - 1]);
            }
          }}
          onBlur={() => {
            if (input.trim()) {
              add(input);
              setInput("");
            }
          }}
          placeholder={value.length ? "" : "digite hashtags separadas por espaço"}
          className="min-w-[120px] flex-1 bg-transparent text-xs outline-none"
        />
      </div>
      <p className="text-[10px] text-muted-foreground">
        ⭐ alta performance · ⏸️ ótima para rotação · ⛔ usada há &lt;3 dias
      </p>
    </div>
  );
}
