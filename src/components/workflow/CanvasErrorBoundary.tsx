import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw, AlertOctagon } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
  remountKey: number;
}

export class CanvasErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, remountKey: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error) {
    console.error("[CanvasErrorBoundary]", error);
  }

  reset = () => {
    this.setState((s) => ({ hasError: false, error: undefined, remountKey: s.remountKey + 1 }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="grid h-full w-full place-items-center af-canvas">
          <div className="max-w-md rounded-xl border border-border bg-card p-6 text-center shadow-lg">
            <AlertOctagon className="mx-auto size-10 text-destructive" />
            <h3 className="mt-3 text-lg font-semibold">O canvas falhou ao renderizar</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {this.state.error?.message ?? "Erro desconhecido."}
            </p>
            <Button onClick={this.reset} className="mt-4">
              <RefreshCw className="size-4" /> Forçar Renderização do Canvas
            </Button>
          </div>
        </div>
      );
    }
    return <div key={this.state.remountKey} className="h-full w-full">{this.props.children}</div>;
  }
}
