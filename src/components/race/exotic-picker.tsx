"use client";

import { useId, useState, useTransition } from "react";
import { cn } from "cn";
import { toggleSelection, useSlip } from "@/components/bet/slip-store";
import { Button } from "@/components/ui/button";
import { formatOdd } from "@/lib/format";
import { exoticSelectionAction } from "@/server/betting/actions";

type ExoticType = "RACE_EXACTA" | "RACE_TRIFECTA";
const TYPES: { type: ExoticType; label: string; size: number; hint: string }[] = [
  { type: "RACE_EXACTA", label: "Exata", size: 2, hint: "1º e 2º, nessa ordem" },
  { type: "RACE_TRIFECTA", label: "Trifeta", size: 3, hint: "1º, 2º e 3º, nessa ordem" },
];
const ERRORS = {
  NOT_FOUND: "Este páreo não aceita essa aposta.",
  CLOSED: "Apostas fechadas: o páreo já largou.",
  INVALID: "Escolha cavalos diferentes que estão no páreo.",
  RATE: "Muitos pedidos seguidos. Espere um minuto e tente de novo.",
} as const;

type Quote = { selectionId: string; marketId: string; label: string; oddMilli: number };

/** Montador de exata/trifeta: escolhe os cavalos por posição, cota no servidor e põe no bilhete. */
export function ExoticPicker({
  eventId,
  eventName,
  runners,
}: {
  eventId: string;
  eventName: string;
  runners: { number: number; horse: string; scratched: boolean }[];
}) {
  const ids = useId();
  const slip = useSlip();
  const [type, setType] = useState<ExoticType>("RACE_EXACTA");
  const [picks, setPicks] = useState<(number | null)[]>([null, null, null]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const conf = TYPES.find((t) => t.type === type)!;
  const field = runners.filter((r) => !r.scratched);

  const requestQuote = (t: ExoticType, p: (number | null)[]) => {
    setQuote(null);
    setError(null);
    const size = TYPES.find((x) => x.type === t)!.size;
    const chosen = p.slice(0, size);
    if (chosen.some((n) => n === null)) return;
    if (new Set(chosen).size !== size) {
      setError("Cada posição precisa de um cavalo diferente.");
      return;
    }
    start(async () => {
      const r = await exoticSelectionAction({ eventId, type: t, numbers: chosen });
      if (r.ok) setQuote(r);
      else setError(ERRORS[r.code]);
    });
  };

  const inSlip = quote && slip.some((s) => s.selectionId === quote.selectionId);

  return (
    <section
      aria-labelledby={`${ids}-t`}
      className="flex flex-col gap-4 rounded-md border border-line bg-surface p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${ids}-t`} className="font-display text-xl font-semibold uppercase">
          Exata e trifeta
        </h2>
        <p className="text-sm text-fg-muted">{conf.hint}</p>
      </div>

      <div role="radiogroup" aria-label="Tipo de aposta combinada" className="flex gap-1">
        {TYPES.map((t) => (
          <button
            key={t.type}
            type="button"
            role="radio"
            aria-checked={type === t.type}
            onClick={() => {
              setType(t.type);
              requestQuote(t.type, picks);
            }}
            className={cn(
              "h-9 rounded-sm px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              type === t.type
                ? "bg-primary text-primary-foreground"
                : "text-fg-muted hover:text-fg",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: conf.size }, (_, pos) => (
          <label key={pos} className="flex flex-col gap-1 text-sm">
            <span className="text-fg-muted">{pos + 1}º lugar</span>
            <select
              value={picks[pos] ?? ""}
              onChange={(e) => {
                const next = [...picks];
                next[pos] = e.target.value ? Number(e.target.value) : null;
                setPicks(next);
                requestQuote(type, next);
              }}
              className="h-10 rounded-sm border border-line-strong bg-background px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <option value="">Escolha</option>
              {field.map((r) => (
                <option key={r.number} value={r.number}>
                  {r.number}. {r.horse}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm">
          {pending ? (
            <span className="text-fg-muted">Calculando…</span>
          ) : error ? (
            error
          ) : quote ? (
            <>
              <span className="text-fg-muted">{conf.label} </span>
              <span className="font-medium">{quote.label}</span>
              <span className="text-fg-muted"> · odd </span>
              <span className="tabular font-mono font-semibold" data-testid="exotic-odd">
                {formatOdd(quote.oddMilli)}
              </span>
            </>
          ) : (
            <span className="text-fg-muted">Escolha os cavalos para ver a odd.</span>
          )}
        </p>
        <Button
          disabled={!quote || pending}
          variant={inSlip ? "outline" : "default"}
          onClick={() =>
            quote &&
            toggleSelection({
              selectionId: quote.selectionId,
              marketId: quote.marketId,
              eventId,
              eventName,
              marketTitle: conf.label,
              label: `${conf.label} ${quote.label}`,
              oddMilli: quote.oddMilli,
            })
          }
        >
          {inSlip ? "Tirar do bilhete" : "Pôr no bilhete"}
        </Button>
      </div>
    </section>
  );
}
