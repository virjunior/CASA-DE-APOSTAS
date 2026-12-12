"use client";

import { useRef, type KeyboardEvent } from "react";
import { cn } from "cn";

export type RadioChip<T extends string> = { value: T; label: string; disabled?: boolean };

/**
 * Grupo de "chips" com papel de rádio, no padrão do ARIA APG: uma parada de Tab só (a opção marcada) e
 * setas/Home/End para trocar, pulando as desabilitadas. O anel de foco tem offset: sem ele, o anel verde
 * some sobre o chip marcado, que também é verde.
 */
export function RadioChips<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
  chipClassName,
}: {
  label: string;
  options: readonly RadioChip<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  chipClassName?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  // A parada de Tab é a marcada; se ela estiver desabilitada, a primeira que não está.
  const current = options.findIndex((o) => o.value === value && !o.disabled);
  const tabStop = current >= 0 ? current : (enabled[0] ?? -1);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const pos = enabled.indexOf(i);
    let next: number | undefined;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = enabled[(pos + 1) % enabled.length];
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      next = enabled[(pos - 1 + enabled.length) % enabled.length];
    else if (e.key === "Home") next = enabled[0];
    else if (e.key === "End") next = enabled[enabled.length - 1];
    if (next === undefined) return;
    e.preventDefault();
    onChange(options[next]!.value);
    refs.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={label} className={cn("flex min-w-0 gap-1", className)}>
      {options.map((o, i) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={o.disabled}
            tabIndex={i === tabStop ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "h-9 rounded-sm px-2.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
              checked ? "bg-primary text-primary-foreground" : "text-fg-muted hover:text-fg",
              chipClassName,
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
