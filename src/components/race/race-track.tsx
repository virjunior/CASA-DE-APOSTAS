"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

type Runner = { number: number; horse: string };

/** Ritmo de cada cavalo, da semente do número: só para a corrida não parecer uma régua. */
function wobble(n: number, t: number) {
  return 0.025 * Math.sin(t * (7 + (n % 5)) + n) * (1 - t);
}

/**
 * Fração do percurso de cada corredor no instante `t` (0 a 1 do páreo). Quem chega em k-ésimo cruza a linha em
 * 0,9 + 0,1·k/(n−1) do tempo; a ordem de chegada vem do servidor (a mesma da liquidação).
 */
export function positionsAt(order: readonly number[], t: number): Map<number, number> {
  const n = order.length;
  const out = new Map<number, number>();
  order.forEach((num, k) => {
    const finish = 0.9 + (n > 1 ? (0.1 * k) / (n - 1) : 0);
    const x = Math.min(1, Math.max(0, t / finish + wobble(num, t)));
    out.set(num, t >= finish ? 1 : Math.min(0.999, x));
  });
  return out;
}

const reducedQuery = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(reducedQuery);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(reducedQuery).matches,
    () => true,
  );
}

/** Páreo correndo (ou encerrado): raias com a posição de cada cavalo, e a chegada no fim. */
export function RaceTrack({
  startsAt,
  durationMs,
  order,
  runners,
}: {
  startsAt: string;
  durationMs: number;
  order: number[];
  runners: Runner[];
}) {
  const reduced = useReducedMotion();
  const start = new Date(startsAt).getTime();
  const [now, setNow] = useState(() => Date.now());

  const running = now < start + durationMs;
  // WCAG 2.2.2: movimento automático que dura mais de 5 s precisa de pausa. Pausar congela só o desenho.
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!running || paused) return;
    // Com movimento reduzido, atualiza de segundo em segundo, sem animação contínua.
    if (reduced) {
      const id = window.setInterval(() => setNow(Date.now()), 1000);
      return () => window.clearInterval(id);
    }
    let raf = 0;
    const tick = () => {
      setNow(Date.now());
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, running, paused]);

  const t = Math.min(1, Math.max(0, (now - start) / durationMs));
  const done = t >= 1;
  const pos = positionsAt(order, t);
  const name = (n: number) => runners.find((r) => r.number === n)?.horse ?? `Nº ${n}`;
  const ranking = [...order].sort(
    (a, b) => pos.get(b)! - pos.get(a)! || order.indexOf(a) - order.indexOf(b),
  );

  return (
    <section aria-labelledby="pista" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="pista" className="font-display text-xl font-semibold uppercase">
          {done ? "Chegada" : "Na pista"}
        </h2>
        {!done ? (
          <div className="flex items-center gap-3">
            <p className="tabular font-mono text-sm text-fg-muted">
              {Math.round(t * 100)}% do percurso
            </p>
            <button
              type="button"
              onClick={() => {
                setPaused((p) => !p);
                setNow(Date.now());
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-line-strong px-2.5 text-xs font-medium hover:border-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {paused ? (
                <Play aria-hidden className="size-3.5" />
              ) : (
                <Pause aria-hidden className="size-3.5" />
              )}
              {paused ? "Retomar" : "Pausar"}
              <span className="sr-only"> a animação da pista</span>
            </button>
          </div>
        ) : null}
      </div>

      <div
        className="relative flex flex-col gap-1 rounded-md border border-line bg-surface p-3"
        aria-hidden="true"
        data-testid="race-track"
      >
        <div className="absolute inset-y-2 right-3 w-0.5 bg-acid-ink" title="Chegada" />
        {order
          .slice()
          .sort((a, b) => a - b)
          .map((n) => (
            <div
              key={n}
              className="relative h-7 border-b border-dashed border-line last:border-b-0"
            >
              <span
                className="absolute top-1/2 flex h-6 min-w-6 -translate-y-1/2 items-center justify-center rounded-full bg-primary px-1.5 tabular font-mono text-xs font-semibold text-primary-foreground"
                style={{
                  left: `calc(${(pos.get(n) ?? 0) * 100}% - ${(pos.get(n) ?? 0) * 1.75}rem)`,
                }}
              >
                {n}
              </span>
            </div>
          ))}
      </div>

      <ol
        className="grid gap-1 text-sm sm:grid-cols-2"
        aria-label={done ? "Ordem de chegada" : "Posições agora"}
      >
        {(done ? order : ranking).slice(0, done ? order.length : 3).map((n, i) => (
          <li key={n} className="flex gap-2">
            <span className="w-8 tabular font-mono text-fg-muted">{i + 1}º</span>
            <span>
              <span className="tabular font-mono">{n}.</span> {name(n)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
