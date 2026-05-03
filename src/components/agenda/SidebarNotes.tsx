import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Textarea } from "@/components/ui/textarea";
import { useProfile, useUpdateProfile } from "@/lib/agenda-api";
import { STATUS_META } from "./StatusChip";
 import { StickyNote, Save, CheckCircle2, Lock } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ProfileProgressCard } from "@/components/profile/ProfileProgressCard";

interface Stats {
  drafts: number;
  scheduled: number;
  posted: number;
  errors: number;
}

export function SidebarNotes({ stats }: { stats: Stats }) {
  const { data: profile } = useProfile();
  const update = useUpdateProfile();
  const [notes, setNotes] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (profile) {
      setNotes((profile as { notes?: string }).notes ?? "");
      setDirty(false);
    }
  }, [profile]);

  async function handleSave() {
    try {
      await update.mutateAsync({ notes } as never);
      setDirty(false);
      toast.success("Notas salvas");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <aside className="flex h-full w-[300px] shrink-0 flex-col gap-4 border-r border-border bg-card/50 p-4">
      {/* Card de Progresso do Perfil */}
      <ProfileProgressCard compact className="mb-2" />

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-sm font-bold">
            <StickyNote className="size-4 text-primary" />
            Notas rápidas
          </h2>
           {dirty && (
             <AccessControl mode="disable">
               <Button size="sm" variant="ghost" onClick={handleSave} className="h-7 px-2 text-xs">
                 <Save className="size-3" /> Salvar
               </Button>
             </AccessControl>
           )}
        </div>
        <Textarea
          placeholder="Ideias, lembretes, briefings..."
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setDirty(true);
          }}
          rows={10}
          className="resize-none bg-background text-sm"
        />
      </div>

      <div className="rounded-xl border border-border bg-background p-3">
        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Resumo do mês
        </h3>
        <ul className="space-y-1.5 text-xs">
          <li>
            <Link
              to="/agenda/acelera-ia"
              className="-mx-2 flex items-center justify-between rounded-md px-2 py-1 transition hover:bg-muted"
              title="Ver todos os rascunhos"
            >
              <span className="flex items-center gap-1.5"><span>📝</span> Rascunhos</span>
              <span className="font-bold">{stats.drafts}</span>
            </Link>
          </li>
          <li className="flex items-center justify-between">
            <span className="flex items-center gap-1.5"><span>📅</span> Agendados</span>
            <span className="font-bold text-emerald-700">{stats.scheduled}</span>
          </li>
          <li className="flex items-center justify-between">
            <span className="flex items-center gap-1.5"><span>✅</span> Publicados</span>
            <span className="font-bold text-emerald-700">{stats.posted}</span>
          </li>
          {stats.errors > 0 && (
            <li className="flex items-center justify-between">
              <span className="flex items-center gap-1.5"><span>⚠️</span> Com erro</span>
              <span className="font-bold text-red-700">{stats.errors}</span>
            </li>
          )}
        </ul>
      </div>

      <div className="rounded-xl border border-border bg-background p-3">
        <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Legenda
        </h3>
        <ul className="space-y-1.5 text-xs">
          {(Object.entries(STATUS_META) as [keyof typeof STATUS_META, (typeof STATUS_META)[keyof typeof STATUS_META]][]).map(
            ([key, meta]) => (
              <li key={key} className="flex items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.dot }}
                />
                <span className="text-muted-foreground">
                  {meta.emoji} {meta.label}
                </span>
              </li>
            ),
          )}
        </ul>
      </div>
    </aside>
  );
}
