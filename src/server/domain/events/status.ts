/**
 * Status de um evento a partir do relógio (D04): o banco guarda o horário de início, e "ao vivo" ou "encerrado" sai
 * da duração típica do esporte. Assim o catálogo não envelhece entre um seed e outro.
 */

export const DURATION_MIN = {
  futebol: 115,
  basquete: 140,
  tenis: 120,
  mma: 25,
  volei: 110,
  esports: 90,
  turfe: 3,
} as const;

export type SportSlug = keyof typeof DURATION_MIN;
export type LiveStatus = "SCHEDULED" | "LIVE" | "FINISHED" | "CANCELLED";

const MINUTE = 60_000;

export function durationMs(sportSlug: string): number {
  return (DURATION_MIN[sportSlug as SportSlug] ?? 120) * MINUTE;
}

export function eventStatusAt(
  ev: { startsAt: Date; status: LiveStatus; sportSlug: string },
  now: Date,
): LiveStatus {
  if (ev.status === "CANCELLED") return "CANCELLED";
  const start = ev.startsAt.getTime();
  const t = now.getTime();
  if (t < start) return "SCHEDULED";
  if (t < start + durationMs(ev.sportSlug)) return "LIVE";
  return "FINISHED";
}

/** Minuto de jogo decorrido (1 no primeiro minuto). Só faz sentido ao vivo. */
export function elapsedMinute(startsAt: Date, now: Date): number {
  return Math.max(1, Math.floor((now.getTime() - startsAt.getTime()) / MINUTE) + 1);
}

/** Janela [início, fim) para buscar no banco os eventos ao vivo de um esporte. */
export function liveWindow(sportSlug: string, now: Date): { from: Date; to: Date } {
  return { from: new Date(now.getTime() - durationMs(sportSlug)), to: now };
}
