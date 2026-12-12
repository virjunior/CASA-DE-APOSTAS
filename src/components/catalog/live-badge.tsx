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
  const ended = live !== undefined && live.status !== "LIVE";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-xs bg-down/15 px-1.5 py-0.5 text-xs font-semibold tracking-wide text-fg uppercase",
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
          {shown}
        </span>
      ) : null}
    </span>
  );
}
