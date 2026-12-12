"use client";

import { cn } from "cn";
import { useLiveEvent } from "@/components/live/live-store";

/**
 * "AO VIVO 37'". Com `eventId`, o relógio acompanha o SSE; sem ele, fica o que veio do servidor.
 * O ponto pulsa só sem reduced-motion; o texto diz o estado, não só a cor.
 */
export function LiveBadge({
  eventId,
  clock,
  stacked = false,
  className,
}: {
  eventId?: string;
  clock?: string | null;
  /** Relógio embaixo do "Ao vivo": para a coluna estreita de horário da lista. */
  stacked?: boolean;
  className?: string;
}) {
  const live = useLiveEvent(eventId ?? null);
  const shown = live?.live?.clock ?? clock ?? null;
  // Antes do 1º evento do SSE, o servidor pode mandar o jogo ainda LIVE com o relógio já em "Fim de jogo".
  const ended = (live !== undefined && live.status !== "LIVE") || shown === "Fim de jogo";
  return (
    <span
      className={cn(
        "relative inline-flex items-center gap-1.5 rounded-xs bg-down/15 px-1.5 py-0.5 text-xs font-semibold tracking-wide text-fg uppercase",
        ended && "bg-surface-2",
        stacked && "flex-col items-start gap-0.5 py-1",
        className,
      )}
      data-testid="live-badge"
    >
      <span className="inline-flex items-center gap-1.5">
        {ended ? null : (
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inline-flex size-full rounded-full bg-down opacity-75 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-down" />
          </span>
        )}
        {ended ? "Encerrado" : "Ao vivo"}
      </span>
      {shown && !ended ? (
        <span className="tabular font-mono normal-case" data-testid="live-clock">
          {/* "Intervalo" em mono não cabe na coluna de 56 px da lista: vaza sobre o nome do time. */}
          {stacked && shown === "Intervalo" ? (
            <>
              <span aria-hidden title="Intervalo">
                Int.
              </span>
              <span className="sr-only">Intervalo</span>
            </>
          ) : (
            shown
          )}
        </span>
      ) : null}
    </span>
  );
}
