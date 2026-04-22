import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";

export function BufferConnectionBanner() {
  return (
    <div className="flex items-center gap-2 border-b border-yellow-500/40 bg-yellow-500/10 px-4 py-2 text-xs">
      <AlertTriangle className="size-4 text-yellow-700" />
      <span className="text-yellow-800">
        Integração Make.com não conectada. Posts ficam como rascunho mas não vão para o Instagram.
      </span>
      <Link to="/agenda/setup-make" className="ml-auto font-medium text-yellow-900 underline">
        Configurar
      </Link>
    </div>
  );
}
