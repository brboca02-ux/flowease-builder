import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Play, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";

interface TestResult {
  ok: boolean;
  run_id: string | null;
  duration_ms: number;
  tick: { triggered?: number; skipped?: number } | null;
  error: string | null;
  note?: string;
}

export function TestAutoPilotButton() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);

  const handleTest = async () => {
    setLoading(true);
    setResult(null);
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) {
        toast.error("Sessão expirada — recarregue a página.");
        return;
      }
      const res = await fetch("/api/public/hooks/test-autopilot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json()) as TestResult;
      setResult(data);
      if (data.ok) {
        toast.success(
          `Tick disparado: ${data.tick?.triggered ?? 0} usuário(s). Aguardando callback…`,
        );
      } else {
        toast.error(`Falhou: ${data.error ?? "erro desconhecido"}`);
      }
    } catch (err) {
      toast.error(`Erro: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Teste manual end-to-end
          </h3>
          <p className="mt-1 text-sm">
            Dispara o tick do auto-pilot agora. Verifique{" "}
            <strong>"Make.com"</strong> acima nos próximos 2 minutos para ver o callback.
          </p>
          {result && (
            <div className="mt-3 space-y-1 rounded-md border border-border bg-muted/30 p-3 text-xs">
              <div className="flex items-center gap-2 font-semibold">
                {result.ok ? (
                  <CheckCircle2 className="size-4 text-emerald-600" />
                ) : (
                  <XCircle className="size-4 text-destructive" />
                )}
                {result.ok ? "Tick disparado com sucesso" : "Tick falhou"}
              </div>
              <div className="font-mono text-muted-foreground">
                Run: {result.run_id?.slice(0, 8) ?? "—"} · Duração: {result.duration_ms}ms
                {result.tick && (
                  <>
                    {" "}
                    · Triggered: {result.tick.triggered ?? 0} · Skipped: {result.tick.skipped ?? 0}
                  </>
                )}
              </div>
              {result.error && <div className="text-destructive">{result.error}</div>}
              {result.note && <div className="text-muted-foreground italic">{result.note}</div>}
            </div>
          )}
        </div>
        <Button onClick={handleTest} disabled={loading} size="sm">
          {loading ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" /> Disparando…
            </>
          ) : (
            <>
              <Play className="mr-2 size-4" /> Testar Auto-Pilot
            </>
          )}
        </Button>
      </div>
    </Card>
  );
}
