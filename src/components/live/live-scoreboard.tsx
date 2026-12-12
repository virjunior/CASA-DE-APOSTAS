"use client";

import type { LiveView } from "@/server/live/live";
import { useLiveEvent } from "./live-store";

const INCIDENT: Record<string, string> = {
  GOAL: "Gol",
  YELLOW_CARD: "Cartão amarelo",
  RED_CARD: "Cartão vermelho",
  CORNER: "Escanteio",
  SCORE: "Cesta",
  SET: "Venceu o",
};

/** Placar do ao vivo: relógio, placar, parciais e lances recentes, tudo pelo SSE. */
export function LiveScoreboard({
  eventId,
  home,
  away,
  initial,
}: {
  eventId: string;
  home: string;
  away: string;
  initial: LiveView;
}) {
  const payload = useLiveEvent(eventId);
  const v = payload?.live ?? initial;
  const name = (side: "HOME" | "AWAY") => (side === "HOME" ? home : away);
  const recent = v.recent.slice(0, 5); // já vem do mais novo para o mais velho
  return (
    <section
      aria-label="Placar ao vivo"
      className="flex flex-col gap-4 rounded-md border border-line bg-surface bg-field-grid px-4 py-6"
      data-testid="live-scoreboard"
    >
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-center">
        <p className="font-display text-xl font-semibold uppercase sm:text-2xl">{home}</p>
        <div className="flex flex-col items-center gap-1">
          <p
            className="tabular font-mono text-3xl font-semibold sm:text-5xl"
            data-testid="scoreboard-score"
          >
            {/* aria-label em <p> não é lido por todo leitor de tela: o texto falado vai num sr-only. */}
            <span aria-hidden>
              {v.home} – {v.away}
            </span>
            <span className="sr-only">
              Placar: {home} {v.home}, {away} {v.away}
            </span>
          </p>
          <p className="tabular font-mono text-sm text-fg-muted" data-testid="scoreboard-clock">
            {v.clock}
          </p>
        </div>
        <p className="font-display text-xl font-semibold uppercase sm:text-2xl">{away}</p>
      </div>
      {v.sets.length ? (
        <p className="text-center text-sm text-fg-muted">
          Parciais:{" "}
          {v.sets.map((s, i) => (
            <span key={i} className="tabular font-mono">
              {i ? " · " : ""}
              {s.side === "HOME" ? s.score : s.score.split("-").reverse().join("-")}
            </span>
          ))}
        </p>
      ) : null}
      {v.suspended && payload?.status !== "FINISHED" ? (
        <p className="text-center text-sm font-medium" role="status">
          Mercados suspensos por um instante
        </p>
      ) : null}
      {recent.length ? (
        <div>
          <h2 className="mb-2 text-sm font-semibold">Lances</h2>
          <ol
            className="flex flex-col gap-1 text-sm"
            aria-live="polite"
            data-testid="live-incidents"
          >
            {recent.map((i) => (
              <li key={`${i.clock}-${i.type}-${i.side}`} className="flex gap-3">
                <span className="w-24 shrink-0 tabular font-mono text-fg-muted">{i.clock}</span>
                <span>
                  {INCIDENT[i.type] ?? i.type}
                  {i.type === "SET"
                    ? ` ${i.clock.replace(/^\d+º /, "")} ${i.value ?? ""}`
                    : ""} · {name(i.side)}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
