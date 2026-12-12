"use client";

import { Lock } from "lucide-react";
import { cn } from "cn";
import { formatOdd, oddTrend } from "@/lib/format";

type OddButtonProps = {
  /** O que se está escolhendo: "Mandante", "Empate", "Mais de 2,5"... */
  label: string;
  /** Nome para o leitor de tela quando o rótulo visível é curto ("1", "X", "Venc."). */
  srLabel?: string;
  oddMilli: number;
  /** Odd anterior; se diferente, mostra seta e cor (nunca só cor). */
  previousOddMilli?: number;
  selected?: boolean;
  suspended?: boolean;
  onToggle?: () => void;
  className?: string;
};

export function OddButton({
  label,
  srLabel,
  oddMilli,
  previousOddMilli,
  selected = false,
  suspended = false,
  onToggle,
  className,
}: OddButtonProps) {
  const trend = oddTrend(oddMilli, previousOddMilli);
  const odd = formatOdd(oddMilli);
  const trendText =
    trend === "same" || previousOddMilli === undefined
      ? ""
      : `, ${trend === "up" ? "subiu" : "caiu"} de ${formatOdd(previousOddMilli)}`;

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={suspended}
      aria-pressed={suspended ? undefined : selected}
      className={cn(
        "group/odd @container relative h-12 min-w-0 rounded-sm border px-2.5 text-left transition-[background-color,border-color,color] duration-(--duration-fast) ease-standard",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-line-strong bg-surface text-fg hover:border-fg",
        suspended &&
          "cursor-not-allowed border-dashed bg-transparent text-fg-muted hover:border-line-strong",
        className,
      )}
    >
      <span className="flex h-full items-center justify-between gap-2 @max-[4.5rem]:flex-col @max-[4.5rem]:items-start @max-[4.5rem]:justify-center @max-[4.5rem]:gap-0">
        <span
          aria-hidden={srLabel ? true : undefined}
          className={cn(
            "max-w-full truncate text-sm @max-[4.5rem]:text-xs",
            selected ? "font-semibold" : "text-fg-muted",
          )}
        >
          {label}
        </span>
        {srLabel ? <span className="sr-only">{srLabel}</span> : null}
        {suspended ? (
          <>
            <Lock aria-hidden className="size-4 shrink-0" />
            <span className="sr-only">, mercado suspenso</span>
          </>
        ) : (
          <span
            // key força a animação de piscar a cada mudança de odd
            key={oddMilli}
            className={cn(
              "flex shrink-0 items-center gap-1 rounded-xs px-1 tabular text-base font-semibold",
              trend !== "same" && "animate-odd-flash",
              !selected && trend === "up" && "text-up",
              !selected && trend === "down" && "text-down",
            )}
          >
            {trend === "up" ? <span aria-hidden>▲</span> : null}
            {trend === "down" ? <span aria-hidden>▼</span> : null}
            {odd}
            {trendText ? <span className="sr-only">{trendText}</span> : null}
          </span>
        )}
      </span>
    </button>
  );
}
