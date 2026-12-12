"use client";

import { useState } from "react";
import { formatCredits } from "@/lib/format";

export type BarPoint = { key: string; label: string; valueCents: number };

/**
 * Barras por dia, uma série só (sem legenda). Valor negativo desce do zero: o sinal está na posição, não na cor
 * (verde × vermelho não passa no teste de daltonismo do tema claro). Passar o mouse mostra o valor; a tabela logo
 * abaixo é o caminho de teclado e leitor de tela.
 */
export function BarChart({ title, points, id }: { title: string; points: BarPoint[]; id: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...points.map((p) => p.valueCents));
  const min = Math.min(0, ...points.map((p) => p.valueCents));
  const span = max - min || 1;
  const zeroPct = (max / span) * 100;
  const h = hover === null ? null : points[hover];

  return (
    <figure className="flex flex-col gap-2" aria-labelledby={`${id}-cap`}>
      <figcaption id={`${id}-cap`} className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{title}</span>
        <span className="tabular font-mono text-sm text-fg-muted" aria-live="polite">
          {h
            ? `${h.label}: ${formatCredits(h.valueCents)}`
            : min < 0
              ? `de ${formatCredits(min)} a ${formatCredits(max)}`
              : `máx. ${formatCredits(max)}`}
        </span>
      </figcaption>
      <div
        aria-hidden
        className="relative flex h-40 items-stretch gap-0.5 border-b border-line"
        onMouseLeave={() => setHover(null)}
      >
        {min < 0 ? (
          <div
            className="absolute inset-x-0 border-t border-line-strong"
            style={{ top: `${zeroPct}%` }}
          />
        ) : null}
        {points.map((p, i) => {
          const pct = (Math.abs(p.valueCents) / span) * 100;
          const neg = p.valueCents < 0;
          return (
            <div key={p.key} className="relative flex-1" onMouseEnter={() => setHover(i)}>
              <div
                className={`absolute inset-x-0 bg-acid-ink ${neg ? "rounded-b-sm" : "rounded-t-sm"} ${hover === i ? "opacity-100" : hover === null ? "opacity-90" : "opacity-50"}`}
                style={
                  neg
                    ? { top: `${zeroPct}%`, height: `${pct}%` }
                    : { bottom: `${100 - zeroPct}%`, height: `${pct}%` }
                }
              />
            </div>
          );
        })}
      </div>
      <div aria-hidden className="flex justify-between text-xs text-fg-muted">
        <span>{points[0]?.label}</span>
        <span>{points.at(-1)?.label}</span>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-fg-muted hover:text-fg">Ver em tabela</summary>
        <table className="mt-2 w-full">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="text-left text-fg-muted">
              <th scope="col" className="py-1 font-normal">
                Dia
              </th>
              <th scope="col" className="py-1 text-right font-normal">
                Créditos
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.key} className="border-t border-line">
                <td className="py-1">{p.label}</td>
                <td className="py-1 text-right tabular font-mono">{formatCredits(p.valueCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
