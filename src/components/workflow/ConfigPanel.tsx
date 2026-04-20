import { useEffect, useState } from "react";
import { useWorkflowStore } from "@/store/workflowStore";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Pin, PinOff, X, Info, Save } from "lucide-react";
import { NODE_REGISTRY } from "@/components/workflow/nodes/nodeRegistry";
import { notifyDemoMode } from "@/lib/demo-notify";

export function ConfigPanel() {
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId);
  const isPinnedConfig = useWorkflowStore((s) => s.isPinnedConfig);
  const togglePinnedConfig = useWorkflowStore((s) => s.togglePinnedConfig);
  const selectNode = useWorkflowStore((s) => s.selectNode);
  const nodes = useWorkflowStore((s) => s.nodes);
  const updateNodeConfig = useWorkflowStore((s) => s.updateNodeConfig);

  const visible = !!selectedNodeId || isPinnedConfig;
  if (!visible) return null;

  const node = nodes.find((n) => n.id === selectedNodeId);

  return (
    <aside className="flex w-96 shrink-0 flex-col border-l border-border bg-background shadow-[-8px_0_24px_-12px_rgb(0_0_0/0.08)]">
      <div className="flex items-center justify-between border-b border-border p-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Configurar
          </p>
          <p className="truncate text-sm font-semibold text-foreground">
            {node ? node.data.title : "Selecione um módulo"}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="icon"
            variant={isPinnedConfig ? "default" : "ghost"}
            onClick={togglePinnedConfig}
            title={isPinnedConfig ? "Desfixar painel" : "Fixar painel"}
          >
            {isPinnedConfig ? <Pin className="size-4" /> : <PinOff className="size-4" />}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => {
              selectNode(null);
              if (isPinnedConfig) togglePinnedConfig();
            }}
            title="Fechar"
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {!node ? (
          <p className="mt-12 text-center text-sm text-muted-foreground">
            Clique em um módulo no canvas para editar suas configurações.
          </p>
        ) : (
          <NodeForm
            key={node.id}
            nodeId={node.id}
            type={node.data.type}
            config={node.data.config}
            onSave={(cfg) => updateNodeConfig(node.id, cfg)}
          />
        )}
      </div>
    </aside>
  );
}

interface NodeFormProps {
  nodeId: string;
  type: string;
  config: Record<string, unknown>;
  onSave: (cfg: Record<string, unknown>) => void;
}

function NodeForm({ type, config, onSave }: NodeFormProps) {
  const [draft, setDraft] = useState<Record<string, unknown>>(config);

  useEffect(() => setDraft(config), [config]);

  const set = (k: string, v: unknown) => setDraft((d) => ({ ...d, [k]: v }));

  const handleSave = () => {
    onSave(draft);
    const hasCredential =
      "apiKey" in draft || "url" in draft || "sheetId" in draft || "token" in draft;
    notifyDemoMode(hasCredential ? "save-credentials" : "save-config");
  };

  const meta = NODE_REGISTRY[type as keyof typeof NODE_REGISTRY];

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-lg border border-border p-3">
        <div
          className="grid size-9 place-items-center rounded-md text-white"
          style={{ background: meta?.color }}
        >
          {meta && <meta.icon className="size-4" />}
        </div>
        <div>
          <p className="text-sm font-semibold">{meta?.label}</p>
          <p className="text-xs text-muted-foreground">Configuração do módulo</p>
        </div>
      </div>

      {type === "googleSheets" && (
        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Demonstração</AlertTitle>
          <AlertDescription>
            Esta é uma planilha local simulada. Para conectar uma planilha real do Google, utilize o
            menu "Integrações" (não implementado).
          </AlertDescription>
        </Alert>
      )}

      {type === "rss" && (
        <>
          <Field label="URL do Feed">
            <Input
              value={(draft.url as string) ?? ""}
              onChange={(e) => set("url", e.target.value)}
              placeholder="https://news.exemplo.com/rss"
            />
          </Field>
          <Field label="Frequência">
            <Select
              value={(draft.frequency as string) ?? "20m"}
              onValueChange={(v) => set("frequency", v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5m">A cada 5 minutos</SelectItem>
                <SelectItem value="20m">A cada 20 minutos</SelectItem>
                <SelectItem value="1h">A cada hora</SelectItem>
                <SelectItem value="1d">Diariamente</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <SectionTitle>Tratamento de Erros</SectionTitle>
          <Toggle
            label="Ignorar e continuar"
            checked={Boolean(draft.ignoreErrors)}
            onChange={(v) => set("ignoreErrors", v)}
          />
        </>
      )}

      {type === "openai" && (
        <>
          <Field label="Modelo">
            <Select
              value={(draft.model as string) ?? "gpt-4o-mini"}
              onValueChange={(v) => set("model", v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gpt-4o-mini">GPT-4o mini</SelectItem>
                <SelectItem value="gpt-4o">GPT-4o</SelectItem>
                <SelectItem value="gpt-4">GPT-4</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Prompt">
            <Textarea
              rows={4}
              value={(draft.prompt as string) ?? ""}
              onChange={(e) => set("prompt", e.target.value)}
              placeholder="Resuma o conteúdo em..."
            />
          </Field>
          <Field label={`Temperature: ${(draft.temperature as number) ?? 0.7}`}>
            <Slider
              min={0}
              max={1}
              step={0.1}
              value={[(draft.temperature as number) ?? 0.7]}
              onValueChange={([v]) => set("temperature", v)}
            />
          </Field>
          <Field label="API Key">
            <Input
              type="password"
              value={(draft.apiKey as string) ?? ""}
              onChange={(e) => set("apiKey", e.target.value)}
              placeholder="sk-..."
            />
          </Field>
        </>
      )}

      {type === "googleSheets" && (
        <>
          <Field label="Spreadsheet ID">
            <Input
              value={(draft.sheetId as string) ?? ""}
              onChange={(e) => set("sheetId", e.target.value)}
              placeholder="1aBcD..."
            />
          </Field>
          <Field label="Aba">
            <Input
              value={(draft.tab as string) ?? ""}
              onChange={(e) => set("tab", e.target.value)}
              placeholder="Posts"
            />
          </Field>
          <Field label="Colunas (CSV)">
            <Input
              value={(draft.columns as string) ?? ""}
              onChange={(e) => set("columns", e.target.value)}
              placeholder="title,summary,status"
            />
          </Field>
        </>
      )}

      {(type === "buffer" || type === "socialPublisher") && (
        <>
          <Field label="Caption">
            <Textarea
              rows={4}
              value={(draft.caption as string) ?? ""}
              onChange={(e) => set("caption", e.target.value)}
              placeholder="{{summary}}\n\n#hashtag"
            />
          </Field>
          <Field label="Perfil">
            <Select
              value={(draft.profile as string) ?? "Instagram Business"}
              onValueChange={(v) => set("profile", v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Instagram Business">Instagram Business</SelectItem>
                <SelectItem value="Facebook Page">Facebook Page</SelectItem>
                <SelectItem value="Twitter/X">Twitter/X</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Token Buffer">
            <Input
              type="password"
              value={(draft.token as string) ?? ""}
              onChange={(e) => set("token", e.target.value)}
              placeholder="bfr-..."
            />
          </Field>
        </>
      )}

      {type === "wordpress" && (
        <>
          <Field label="URL do site">
            <Input
              value={(draft.siteUrl as string) ?? ""}
              onChange={(e) => set("siteUrl", e.target.value)}
              placeholder="https://blog.exemplo.com"
            />
          </Field>
          <Field label="Status do post">
            <Select
              value={(draft.status as string) ?? "draft"}
              onValueChange={(v) => set("status", v)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Rascunho</SelectItem>
                <SelectItem value="publish">Publicado</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </>
      )}

      {type === "schedule" && (
        <Field label="Cron">
          <Input
            value={(draft.cron as string) ?? ""}
            onChange={(e) => set("cron", e.target.value)}
            placeholder="*/20 * * * *"
          />
        </Field>
      )}

      {type === "webhook" && (
        <Field label="Endpoint URL">
          <Input value="/api/hooks/abc123 (mock)" disabled />
        </Field>
      )}

      {type === "pinterest" && (
        <Field label="Board ID">
          <Input
            value={(draft.boardId as string) ?? ""}
            onChange={(e) => set("boardId", e.target.value)}
          />
        </Field>
      )}

      <Button onClick={handleSave} className="w-full">
        <Save className="size-4" /> Salvar configurações
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-semibold text-foreground">{label}</Label>
      {children}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-b border-border pb-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
      {children}
    </p>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-md border border-border p-3">
      <Label className="text-sm">{label}</Label>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
