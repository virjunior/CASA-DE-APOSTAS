"use client";

import { useLiveEvent } from "./live-store";

/** Placar de um lado que acompanha o SSE do ao vivo. */
export function LiveScore({
  eventId,
  side,
  initial,
  className,
}: {
  eventId: string;
  side: "home" | "away";
  initial: number | null;
  className?: string;
}) {
  const live = useLiveEvent(eventId)?.live;
  const value = live ? live[side] : initial;
  return (
    <span className={className} data-testid={`live-score-${side}`}>
      {value ?? ""}
    </span>
  );
}
