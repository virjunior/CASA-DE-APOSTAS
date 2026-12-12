"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  const t = setInterval(cb, 30_000);
  return () => clearInterval(t);
};
/** Arredondado ao meio minuto: o mesmo valor entre leituras, como o useSyncExternalStore exige. */
const readMinute = () => Math.floor(Date.now() / 30_000) * 30_000;

/** Tempo de jogo à vista (regra da fase 16c). Conta a partir da sessão de jogo, não do login. */
export function SessionClock({ startedAt }: { startedAt: string | null }) {
  // Relógio de 30 em 30 s; no servidor, null (o minuto só aparece no navegador, sem divergir na hidratação).
  const now = useSyncExternalStore(subscribe, readMinute, () => null);
  const min =
    startedAt && now ? Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 60_000)) : 0;
  return (
    <p className="text-sm text-fg-muted" data-testid="session-clock">
      {startedAt ? (
        <>
          Jogando há <span className="tabular font-mono text-fg">{min}</span>{" "}
          {min === 1 ? "minuto" : "minutos"}.
        </>
      ) : (
        "Sessão de jogo ainda não começou."
      )}{" "}
      <Link href="/jogo-responsavel" className="underline">
        Limites de tempo e perda
      </Link>
    </p>
  );
}
