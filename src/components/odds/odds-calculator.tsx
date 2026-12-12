"use client";

import { useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatCredits, formatOdd, parseCredits } from "@/lib/format";
import {
  analyzeMarket,
  formatBps,
  impliedBps,
  parseOdd,
  stakeResult,
  toAmerican,
  toFractional,
} from "@/lib/odds-calc";

const ODD_ERROR = "Digite uma odd decimal entre 1,01 e 1000, como 2,15.";
const MAX_STAKE_CENTS = 100_000_000;

function Field({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  inputMode = "decimal",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error: string | null;
  hint?: string;
  inputMode?: "decimal" | "numeric";
}) {
  const described = [hint ? `${id}-hint` : null, error ? `${id}-err` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode={inputMode}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={described || undefined}
        className="max-w-40 tabular font-mono"
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-fg-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-err`} className="text-sm font-medium text-down">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Result({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border border-line bg-surface-2 px-3 py-2">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="tabular font-mono text-lg font-semibold" data-testid={testId}>
        {value}
      </dd>
    </div>
  );
}

/** Uma odd: os outros formatos, a probabilidade que ela embute e quanto rende uma aposta. */
export function OddConverter() {
  const id = `conv${useId()}`;
  const [oddText, setOddText] = useState("2,50");
  const [stakeText, setStakeText] = useState("10");
  const odd = parseOdd(oddText);
  const stake = parseCredits(stakeText);
  const stakeOk = stake !== null && stake > 0 && stake <= MAX_STAKE_CENTS;
  const r = odd && stakeOk ? stakeResult(stake, odd) : null;

  return (
    <div className="flex flex-col gap-5 rounded-md border border-line bg-surface p-4 sm:p-5">
      <h3 className="font-display text-lg font-semibold uppercase">Conversor e retorno</h3>
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        <Field
          id={`${id}-odd`}
          label="Odd decimal"
          value={oddText}
          onChange={setOddText}
          error={oddText.trim() && !odd ? ODD_ERROR : null}
        />
        <Field
          id={`${id}-stake`}
          label="Aposta (créditos)"
          value={stakeText}
          onChange={setStakeText}
          error={stakeText.trim() && !stakeOk ? "Digite um valor como 10 ou 25,50." : null}
        />
      </div>
      <dl
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
        aria-live="polite"
        aria-label="Resultado do conversor"
      >
        <Result
          label="Fracionária"
          value={odd ? toFractional(odd) : "—"}
          testId="calc-fractional"
        />
        <Result label="Americana" value={odd ? toAmerican(odd) : "—"} testId="calc-american" />
        <Result
          label="Probabilidade implícita"
          value={odd ? formatBps(impliedBps(odd)) : "—"}
          testId="calc-implied"
        />
        <Result
          label="Retorno"
          value={r ? formatCredits(r.returnCents) : "—"}
          testId="calc-return"
        />
        <Result label="Lucro" value={r ? formatCredits(r.profitCents) : "—"} testId="calc-profit" />
      </dl>
    </div>
  );
}

/** Todas as odds de um mercado: a margem embutida e as odds sem ela. */
export function MarginCalculator() {
  const id = `marg${useId()}`;
  const [texts, setTexts] = useState(["2,10", "3,30", "3,60"]);
  const labels = ["Casa", "Empate", "Fora"];
  const odds = texts.map(parseOdd);
  const filled = odds.filter((o, i) => o !== null || texts[i]!.trim());
  const valid = odds.filter((o): o is number => o !== null);
  const ready = valid.length >= 2 && filled.length === valid.length;
  const a = ready ? analyzeMarket(valid) : null;
  const rows = a
    ? odds
        .flatMap((o, i) => (o === null ? [] : [{ i, odd: o }]))
        .map((r, k) => ({ ...r, ...a.fair[k]! }))
    : [];

  return (
    <div className="flex flex-col gap-5 rounded-md border border-line bg-surface p-4 sm:p-5">
      <h3 className="font-display text-lg font-semibold uppercase">Margem de um mercado</h3>
      <p className="text-sm text-fg-muted">
        Preencha todas as saídas possíveis. Para um mercado de duas saídas (sim/não, mais/menos),
        deixe o empate vazio.
      </p>
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        {texts.map((t, i) => (
          <Field
            key={i}
            id={`${id}-${i}`}
            label={labels[i]!}
            value={t}
            onChange={(v) => setTexts((prev) => prev.map((p, j) => (j === i ? v : p)))}
            error={t.trim() && !odds[i] ? ODD_ERROR : null}
          />
        ))}
      </div>
      <div aria-live="polite" className="flex flex-col gap-3">
        {a ? (
          <>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Result
                label="Soma das probabilidades"
                value={formatBps(a.bookBps)}
                testId="calc-book"
              />
              <Result label="Margem da casa" value={formatBps(a.marginBps)} testId="calc-margin" />
            </dl>
            <table className="w-full max-w-md text-sm">
              <caption className="sr-only">Odds sem a margem</caption>
              <thead>
                <tr className="border-b border-line text-left text-fg-muted">
                  <th scope="col" className="py-2 pr-3 font-normal">
                    Saída
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-normal">
                    Publicada
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-normal">
                    Chance justa
                  </th>
                  <th scope="col" className="py-2 text-right font-normal">
                    Odd justa
                  </th>
                </tr>
              </thead>
              <tbody className="tabular font-mono">
                {rows.map((r) => (
                  <tr key={r.i} className="border-b border-line last:border-b-0">
                    <th scope="row" className="py-2 pr-3 text-left font-sans font-medium">
                      {labels[r.i]}
                    </th>
                    <td className="py-2 pr-3 text-right">{formatOdd(r.odd)}</td>
                    <td className="py-2 pr-3 text-right">{formatBps(r.probBps)}</td>
                    <td className="py-2 text-right" data-testid={`calc-fair-${r.i}`}>
                      {formatOdd(r.fairOddMilli)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="text-sm text-fg-muted">Preencha pelo menos duas odds válidas.</p>
        )}
      </div>
    </div>
  );
}
