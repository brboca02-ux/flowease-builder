/**
 * Hook de sincronização periódica do Bloco 5 com o Supabase.
 */

import { useEffect } from "react";
import { useRevisaoHumanaStore } from "@/stores/revisaoHumanaStore";

const SYNC_INTERVAL_MS = 10000; // 10s para sync em background

export function useRevisaoSync(enabled: boolean = true): void {
  const fetchItems = useRevisaoHumanaStore((s) => s.fetchItems);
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
      if (!visible) return;
      // Atualiza o tempo local
      tick();
      // Busca atualizações do banco
      fetchItems();
    }, SYNC_INTERVAL_MS);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, tick, fetchItems]);
}

