"use client";

import { useCallback, useEffect, useState } from "react";
import type { BuilderQuote } from "@/server/domain/betting/builder";

/** Cotação do "criar aposta" para as seleções do bilhete; `null` enquanto carrega ou quando desligado. */
export function useBuilderQuote(ids: string[], enabled: boolean) {
  const key = enabled ? [...ids].sort().join(",") : "";
  const [state, setState] = useState<{ key: string; quote: BuilderQuote } | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    fetch(`/api/builder?ids=${encodeURIComponent(key)}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<BuilderQuote>) : null))
      .then((quote) => alive && quote && setState({ key, quote }))
      .catch(() => {
        // Sem rede: fica sem cotação; o botão de apostar continua desligado.
      });
    return () => {
      alive = false;
    };
  }, [key, nonce]);

  const reload = useCallback(() => setNonce((x) => x + 1), []);
  return { quote: state && state.key === key ? state.quote : null, reload };
}
