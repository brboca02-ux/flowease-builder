import { useMemo } from "react";
import { scoreCaption } from "@/lib/quality-score";

export function QualityScoreV3({ caption, hashtags }: { caption: string; hashtags: string[] }) {
  const score = useMemo(() => scoreCaption(caption, hashtags), [caption, hashtags]);
  const pct = Math.round((score.total / score.max) * 100);
  const color = pct >= 70 ? "bg-emerald-500" : pct >= 40 ? "bg-amber-500" : "bg-destructive";

  return (
    <div className="rounded-md border border-border bg-card p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Qualidade
        </span>
        <span className="text-lg font-bold tabular-nums">{score.total}/{score.max}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
        <div className={`h-full ${color} transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <ul className="mt-3 space-y-1 text-xs">
        <Row label={score.hook.label} score={score.hook.score} max={score.hook.max} />
        <Row label={score.question.label} score={score.question.score} max={score.question.max} />
        <Row label={score.cta.label} score={score.cta.score} max={score.cta.max} />
        <Row label={score.hashtags.label} score={score.hashtags.score} max={score.hashtags.max} />
        <Row label={score.structure.label} score={score.structure.score} max={score.structure.max} />
      </ul>
      {score.tips.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-medium text-primary">
            💡 Como melhorar ({score.tips.length})
          </summary>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {score.tips.map((t, i) => (
               <li key={i}>• {t.text}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Row({ label, score, max }: { label: string; score: number; max: number }) {
  return (
    <li className="flex items-center justify-between">
      <span className="truncate text-muted-foreground">{label}</span>
      <span className="font-mono tabular-nums">{score}/{max}</span>
    </li>
  );
}
