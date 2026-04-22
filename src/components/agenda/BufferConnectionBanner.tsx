import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useProfile } from "@/lib/agenda-api";

const DISMISS_KEY = "make_banner_dismissed_v1";

export function BufferConnectionBanner() {
  const { data: profile } = useProfile();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
  }, []);

  if (!profile) return null;

  // Estado: NÃO conectado → banner amarelo (continua aparecendo sempre)
  if (!profile.buffer_connected) {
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

  // Estado: conectado → banner azul discreto, dismissível
  if (dismissed) return null;

  return (
    <div className="flex items-center gap-2 border-b border-blue-500/40 bg-blue-500/10 px-4 py-2 text-xs">
      <CheckCircle2 className="size-4 text-blue-600" />
      <span className="text-blue-800 dark:text-blue-300">
        ✓ Conexão Make.com ativa. Seus posts estão sendo automatizados!
      </span>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(DISMISS_KEY, "1");
          setDismissed(true);
        }}
        className="ml-auto rounded p-1 text-blue-700 hover:bg-blue-500/20"
        aria-label="Dispensar"
      >
        <X className="size-3" />
      </button>
    </div>
  );
}
