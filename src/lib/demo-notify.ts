import { toast } from "sonner";
import { Info } from "lucide-react";
import { createElement } from "react";

export type DemoAction = "run" | "save-credentials" | "save-config";

const messages: Record<DemoAction, { title: string; description: string }> = {
  run: {
    title: "🛠️ Modo Simulação Ativo",
    description:
      "Esta é uma demonstração visual educacional. As credenciais não são enviadas a servidores reais.",
  },
  "save-credentials": {
    title: "🛠️ Modo Simulação Ativo",
    description:
      "Suas credenciais foram salvas localmente. Esta versão demo não envia dados a servidores reais.",
  },
  "save-config": {
    title: "✅ Configuração salva",
    description: "As alterações foram aplicadas a este fluxo (armazenado no seu navegador).",
  },
};

export function notifyDemoMode(action: DemoAction) {
  const { title, description } = messages[action];
  toast(title, {
    description,
    duration: 5000,
    icon: createElement(Info, { className: "h-4 w-4" }),
  });
}
