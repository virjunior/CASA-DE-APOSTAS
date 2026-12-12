"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type Announce = (message: string) => void;

const AnnounceContext = createContext<Announce | null>(null);

/**
 * Aviso da página que sobrevive à lista. Um cash out total tira a aposta de "Em aberto": o cartão some com a sua
 * mensagem e com o foco, e quem usa leitor de tela fica sem confirmação. Aqui a mensagem fica no topo e leva o foco.
 */
export function PageAnnouncer({ children }: { readonly children: ReactNode }) {
  // `n` muda a cada aviso, para focar de novo mesmo quando o texto se repete.
  const [state, setState] = useState<{ message: string; n: number } | null>(null);
  const ref = useRef<HTMLParagraphElement>(null);
  const announce = useCallback<Announce>(
    (message) => setState((s) => ({ message, n: (s?.n ?? 0) + 1 })),
    [],
  );
  // Foco depois do commit: chamado dentro de uma transição, o texto só aparece quando ela termina, e antes disso o
  // parágrafo vazio está escondido (`empty:hidden`) e não aceita foco.
  useEffect(() => {
    if (state) ref.current?.focus();
  }, [state]);
  return (
    <AnnounceContext.Provider value={announce}>
      <p
        ref={ref}
        role="status"
        tabIndex={-1}
        data-testid="page-status"
        className="rounded-sm border border-acid-ink px-4 py-3 text-sm empty:hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {state?.message}
      </p>
      {children}
    </AnnounceContext.Provider>
  );
}

/** `null` fora do `PageAnnouncer`: quem chama mostra a mensagem no próprio lugar. */
export function usePageAnnounce(): Announce | null {
  return useContext(AnnounceContext);
}
