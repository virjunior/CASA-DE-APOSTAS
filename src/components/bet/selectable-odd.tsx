"use client";

import { OddButton } from "./odd-button";
import { toggleSelection, useSlip, type SlipSelection } from "./slip-store";

type Props = Omit<SlipSelection, "oddMilli"> & {
  oddMilli: number;
  /** Rótulo curto dentro do botão ("1", "X", "2", "Mais"). O nome completo vai para o bilhete. */
  shortLabel?: string;
  suspended?: boolean;
  className?: string;
};

export function SelectableOdd({ shortLabel, suspended, className, ...sel }: Props) {
  const slip = useSlip();
  const selected = slip.some((s) => s.selectionId === sel.selectionId);
  return (
    <OddButton
      label={shortLabel ?? sel.label}
      oddMilli={sel.oddMilli}
      selected={selected}
      suspended={suspended}
      onToggle={() => toggleSelection(sel)}
      className={className}
    />
  );
}
