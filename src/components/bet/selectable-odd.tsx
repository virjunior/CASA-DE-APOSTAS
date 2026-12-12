"use client";

import { useState } from "react";
import { useLiveEvent } from "@/components/live/live-store";
import { OddButton } from "./odd-button";
import { toggleSelection, useSlip, type SlipSelection } from "./slip-store";

type Props = Omit<SlipSelection, "oddMilli"> & {
  oddMilli: number;
  /** Rótulo curto dentro do botão ("1", "X", "2", "Mais"). O nome completo vai para o bilhete. */
  shortLabel?: string;
  suspended?: boolean;
  /** Evento ao vivo: assina o SSE e acompanha odd e suspensão. */
  live?: boolean;
  className?: string;
};

export function SelectableOdd({ shortLabel, suspended, live, className, ...sel }: Props) {
  const slip = useSlip();
  const market = useLiveEvent(live ? sel.eventId : null)?.markets[sel.marketId];
  const oddMilli = market?.odds[sel.selectionId] ?? sel.oddMilli;
  const isSuspended = market ? !market.open : suspended;

  // Odd anterior para a seta ▲/▼: ajuste de estado durante o render, sem efeito.
  const [track, setTrack] = useState({
    current: oddMilli,
    previous: undefined as number | undefined,
  });
  if (track.current !== oddMilli) setTrack({ current: oddMilli, previous: track.current });

  const selected = slip.some((s) => s.selectionId === sel.selectionId);
  return (
    <OddButton
      label={shortLabel ?? sel.label}
      srLabel={
        shortLabel && shortLabel !== sel.label ? `${sel.label}, ${sel.marketTitle}` : undefined
      }
      oddMilli={oddMilli}
      previousOddMilli={track.previous}
      selected={selected}
      suspended={isSuspended}
      onToggle={() => toggleSelection({ ...sel, oddMilli })}
      className={className}
    />
  );
}
