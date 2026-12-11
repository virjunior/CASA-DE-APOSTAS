"use client";

import { useEffect, useState } from "react";
import type { OddsSnapshot } from "@/app/api/odds/route";

/** Consulta as odds atuais das seleções do bilhete a cada `intervalMs`, e quando a lista muda. */
export function useLiveOdds(ids: string[], intervalMs = 10_000): OddsSnapshot {
  const [snap, setSnap] = useState<OddsSnapshot>({});
  const key = [...ids].sort().join(",");

  useEffect(() => {
    if (!key) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/odds?ids=${encodeURIComponent(key)}`, { cache: "no-store" });
        if (res.ok && alive) setSnap((await res.json()) as OddsSnapshot);
      } catch {
        // Sem rede: mantém o último retrato; o servidor confere de novo na hora de apostar.
      }
    };
    void load();
    const t = window.setInterval(load, intervalMs);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [key, intervalMs]);

  return snap;
}
