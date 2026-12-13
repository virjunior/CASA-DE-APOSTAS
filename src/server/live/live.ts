/**
 * Ponte entre o banco e o simulador: dado um evento lido do Prisma, calcula o estado ao vivo e as odds do momento.
 * Toda leitura de odd (catálogo, bilhete, aposta, SSE) passa por aqui, então todas veem o mesmo número.
 */
import type { SportSlug } from "@/server/domain/events/status";
import { eventStatusAt } from "@/server/domain/events/status";
import { liveMarketOdds, type LiveMarketOdds } from "@/server/domain/live/odds";
import { applyShift } from "@/server/domain/risk/move";
import {
  buildTimeline,
  liveStateAt,
  type LiveState,
  type Timeline,
} from "@/server/domain/live/timeline";

export type LiveEventLike = {
  id: string;
  simSeed: number;
  startsAt: Date;
  status: "SCHEDULED" | "LIVE" | "FINISHED" | "CANCELLED";
  details?: unknown;
  competition: { sport: { slug: string } };
  participants: { role: string; participant: { rating: number } }[];
};

export type LiveMarketLike = {
  id: string;
  type: string;
  lineX100: number | null;
  marginBps: number;
  status: string;
  /** `shiftBps`: deslocamento pelo dinheiro apostado (fase 18, D45), aplicado por cima da odd do modelo. */
  selections: { id: string; code: string; oddMilli: number; shiftBps: number }[];
};

// A linha do tempo é pura e só depende do evento: guarda as últimas, para não refazer a cada leitura.
const cache = new Map<string, Timeline>();
const CACHE_MAX = 500;

function ratings(ev: LiveEventLike) {
  const r = (role: string) => ev.participants.find((p) => p.role === role)?.participant.rating;
  const home = r("HOME");
  const away = r("AWAY");
  return home === undefined || away === undefined ? null : { home, away };
}

/** Jogo real (veio de provider): sem ao vivo simulado, que mostraria um placar inventado para times de verdade. */
export function isRealEvent(ev: { details?: unknown }): boolean {
  const d = ev.details as { provider?: unknown } | null | undefined;
  return typeof d?.provider === "string";
}

export function timelineFor(ev: LiveEventLike): Timeline | null {
  if (isRealEvent(ev)) return null;
  const slug = ev.competition.sport.slug as SportSlug;
  if (slug === "turfe") return null;
  const rt = ratings(ev);
  if (!rt) return null;
  const key = `${ev.id}:${ev.simSeed}:${ev.startsAt.getTime()}:${rt.home}:${rt.away}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const rounds = (ev.details as { rounds?: number } | null | undefined)?.rounds;
  const t = buildTimeline({
    sportSlug: slug,
    simSeed: ev.simSeed,
    startsAt: ev.startsAt,
    homeRating: rt.home,
    awayRating: rt.away,
    rounds: typeof rounds === "number" ? rounds : undefined,
  });
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, t);
  return t;
}

export function isLive(ev: LiveEventLike, now: Date): boolean {
  return (
    eventStatusAt(
      { startsAt: ev.startsAt, status: ev.status, sportSlug: ev.competition.sport.slug },
      now,
    ) === "LIVE"
  );
}

/** Estado ao vivo; `null` fora do ao vivo e no turfe (páreo de 3 minutos, sem placar). */
export function liveStateFor(ev: LiveEventLike, now: Date): LiveState | null {
  if (!isLive(ev, now)) return null;
  const t = timelineFor(ev);
  return t ? liveStateAt(t, ev.startsAt, now) : null;
}

/**
 * Odds do mercado agora. Antes do início, as do banco (e o status gravado). Ao vivo, as calculadas; páreo em
 * andamento, mercado sem modelo ao vivo e evento encerrado ficam fechados.
 */
export function currentMarketOdds(ev: LiveEventLike, m: LiveMarketLike, now: Date): LiveMarketOdds {
  const base = modelMarketOdds(ev, m, now);
  const shift = new Map(m.selections.map((s) => [s.id, s.shiftBps]));
  return {
    ...base,
    odds: Object.fromEntries(
      Object.entries(base.odds).map(([id, o]) => [id, applyShift(o, shift.get(id) ?? 0)]),
    ),
  };
}

/** Odds do modelo, sem o deslocamento do dinheiro: a base para recalcular o deslocamento. */
export function modelMarketOdds(ev: LiveEventLike, m: LiveMarketLike, now: Date): LiveMarketOdds {
  const status = eventStatusAt(
    { startsAt: ev.startsAt, status: ev.status, sportSlug: ev.competition.sport.slug },
    now,
  );
  const stored = Object.fromEntries(m.selections.map((s) => [s.id, s.oddMilli]));
  if (status === "SCHEDULED") return { open: m.status === "OPEN", odds: stored };
  const t = status === "LIVE" ? timelineFor(ev) : null;
  const rt = ratings(ev);
  // Encerrado (esperando liquidação), páreo correndo ou mercado sem modelo: fechado, com a última odd para mostrar.
  if (!t || !rt || m.status !== "OPEN") return { open: false, odds: stored };
  const live = liveMarketOdds(m, {
    timeline: t,
    state: liveStateAt(t, ev.startsAt, now),
    homeRating: rt.home,
    awayRating: rt.away,
  });
  return live.open ? live : { open: false, odds: stored };
}

/** O que a tela precisa do estado ao vivo (vai no HTML e no SSE). */
export type LiveView = {
  clock: string;
  home: number;
  away: number;
  sets: { side: "HOME" | "AWAY"; score: string }[];
  recent: { clock: string; type: string; side: "HOME" | "AWAY"; value?: number | string }[];
  suspended: boolean;
};

export function liveViewFor(ev: LiveEventLike, now: Date): LiveView | null {
  const s = liveStateFor(ev, now);
  if (!s) return null;
  return {
    clock: s.clock,
    home: s.home,
    away: s.away,
    sets: s.sets,
    recent: s.recent.map(({ clock, type, side, value }) => ({ clock, type, side, value })),
    suspended: s.suspended,
  };
}
