/**
 * Hook de sincronização periódica do Bloco 5.
 *
 * Mock: dispara `tickSync()` no store a cada 5s para revalidar contadores
 * de tempo, slots e estado derivado. Quando houver backend, este é o ponto
 * de plug para fazer um `fetch` real e reconciliar `items` com o servidor.
 *
 * Não causa re-render desnecessário em quem não consome `syncTick` ou
 * `lastSync`, pois o store usa seleção por chave.
 */

import { useEffect } from "react";
import { useRevisaoHumanaStore } from "@/stores/revisaoHumanaStore";

const SYNC_INTERVAL_MS = 5000;

export function useRevisaoSync(enabled: boolean = true): void {
  const tick = useRevisaoHumanaStore((s) => s.tickSync);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined") return;

    let visible = !document.hidden;
    const onVisibility = () => {
      visible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);

    const id = window.setInterval(() => {
      // Pausa quando a aba está oculta — economia de trabalho.
      if (!visible) return;
      tick();
    }, SYNC_INTERVAL_MS);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, tick]);
}
