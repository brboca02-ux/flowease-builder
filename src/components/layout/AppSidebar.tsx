 import { Plus, LayoutTemplate, Database, GripVertical, Lock } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { Button } from "@/components/ui/button";
import { NODE_REGISTRY, TRIGGERS, ACTIONS } from "@/components/workflow/nodes/nodeRegistry";
import type { AppNodeType } from "@/store/workflowStore";
import { useWorkflowStore } from "@/store/workflowStore";
import { TEMPLATES } from "@/components/templates/templateDefinitions";
import { toast } from "sonner";

interface Props {
  onOpenTemplates: () => void;
  onOpenDataStore: () => void;
}

export function AppSidebar({ onOpenTemplates, onOpenDataStore }: Props) {
  const newWorkflow = useWorkflowStore((s) => s.newWorkflow);
  const loadTemplate = useWorkflowStore((s) => s.loadTemplate);

  return (
    <aside className="flex w-[280px] shrink-0 flex-col border-r border-border bg-sidebar">
      {/* Brand + new */}
      <div className="border-b border-border p-4">
        <div className="flex items-center gap-2">
          <div
            className="grid size-9 place-items-center rounded-lg text-white shadow-md"
            style={{
              background: "linear-gradient(135deg, var(--brand-buffer) 0%, var(--brand-openai) 100%)",
            }}
          >
            <span className="text-base font-black">⚡</span>
          </div>
          <div className="leading-tight">
            <p className="text-sm font-bold text-sidebar-foreground">AutoFlow</p>
            <p className="text-[11px] font-medium text-muted-foreground">Academy</p>
          </div>
        </div>
         <AccessControl mode="disable">
           <Button
             className="mt-3 w-full bg-emerald-600 text-white hover:bg-emerald-700"
             size="sm"
             onClick={() => {
               newWorkflow();
               toast.success("Novo workflow criado");
             }}
           >
             <Plus className="size-4" /> New Workflow
           </Button>
         </AccessControl>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <Section title="TRIGGERS">
          {TRIGGERS.map((t) => (
            <DraggableModule key={t} type={t} />
          ))}
        </Section>

        <Section title="ACTIONS">
          {ACTIONS.map((t) => (
            <DraggableModule key={t} type={t} />
          ))}
        </Section>

        <Section title="MODELOS">
           {TEMPLATES.map((tpl) => (
             <AccessControl key={tpl.id} mode="disable">
               <button
                 type="button"
                 onClick={() => {
                   loadTemplate(tpl.nodes, tpl.edges, tpl.title);
                   toast.success(`Template "${tpl.title}" carregado`);
                 }}
                 className="w-full rounded-md border border-sidebar-border bg-card p-2 text-left text-xs transition-colors hover:border-primary hover:bg-accent"
               >
                 <span className="mr-1">{tpl.emoji}</span>
                 <span className="font-medium">{tpl.title}</span>
               </button>
             </AccessControl>
           ))}
          <Button variant="outline" size="sm" className="mt-1 w-full" onClick={onOpenTemplates}>
            <LayoutTemplate className="size-4" /> Ver todos
          </Button>
        </Section>
      </div>

      <div className="border-t border-border p-3">
        <button
          type="button"
          onClick={onOpenDataStore}
          className="flex w-full items-center gap-2 rounded-md p-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-accent"
        >
          <Database className="size-4 text-primary" />
          📊 Meus Dados
        </button>
      </div>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function DraggableModule({ type }: { type: AppNodeType }) {
  const meta = NODE_REGISTRY[type];
  const Icon = meta.icon;
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("application/autoflow", type);
        e.dataTransfer.effectAllowed = "move";
      }}
      className="group flex cursor-grab items-center gap-2 rounded-md border border-sidebar-border bg-card p-2 transition-all hover:border-primary hover:shadow-sm active:cursor-grabbing"
      title={`Arraste ${meta.label} para o canvas`}
    >
      <GripVertical className="size-3 text-muted-foreground/50 group-hover:text-muted-foreground" />
      <div
        className="grid size-7 shrink-0 place-items-center rounded-md text-white"
        style={{ background: meta.color }}
      >
        <Icon className="size-3.5" />
      </div>
      <span className="flex-1 truncate text-xs font-medium text-foreground">{meta.label}</span>
    </div>
  );
}
