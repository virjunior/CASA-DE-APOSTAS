/**
 * Leituras do catálogo para as telas. O status de cada evento sai do relógio (domain/events/status), não da coluna,
 * para o catálogo não envelhecer entre um seed e outro.
 */
import "server-only";
import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { MAIN_MARKET, type MarketTypeName } from "@/lib/markets";
import { prisma } from "@/server/db/prisma";
import { finalOutcome } from "@/server/domain/events/outcome";
import { DURATION_MIN, eventStatusAt, type LiveStatus } from "@/server/domain/events/status";
import { runnerRating } from "@/server/domain/odds/markets";
import { currentMarketOdds, liveViewFor, type LiveView } from "@/server/live/live";

const MAX_DURATION_MS = Math.max(...Object.values(DURATION_MIN)) * 60_000;

const listInclude = {
  competition: { include: { sport: true } },
  participants: { include: { participant: true } },
  markets: {
    orderBy: { sortOrder: "asc" },
    include: { selections: { orderBy: { sortOrder: "asc" } } },
  },
  _count: { select: { markets: true, runners: true } },
} satisfies Prisma.EventInclude;

type ListRow = Prisma.EventGetPayload<{ include: typeof listInclude }>;

export type SelectionView = {
  id: string;
  code: string;
  label: string;
  oddMilli: number;
};

export type MarketView = {
  id: string;
  type: MarketTypeName;
  lineX100: number | null;
  status: "OPEN" | "SUSPENDED" | "SETTLED" | "VOID";
  selections: SelectionView[];
};

export type Side = { id: string; name: string; shortName: string | null };

export type EventCard = {
  id: string;
  kind: "MATCH" | "RACE";
  name: string | null;
  startsAt: Date;
  status: LiveStatus;
  /** Estado do simulador quando ao vivo (relógio, placar, lances). */
  live: LiveView | null;
  homeScore: number | null;
  awayScore: number | null;
  sport: { slug: string; name: string };
  competition: { id: string; slug: string; name: string };
  home: Side | null;
  away: Side | null;
  mainMarket: MarketView | null;
  marketCount: number;
  runnerCount: number;
  details: Record<string, string | number> | null;
};

/** Mercado com as odds do momento: ao vivo, as do simulador; senão, as do banco. */
function toMarket(m: ListRow["markets"][number], e: ListRow, now: Date): MarketView {
  const cur = currentMarketOdds(e, m, now);
  return {
    id: m.id,
    type: m.type as MarketTypeName,
    lineX100: m.lineX100,
    status: cur.open ? m.status : m.status === "OPEN" ? "SUSPENDED" : m.status,
    selections: m.selections.map((s) => ({
      id: s.id,
      code: s.code,
      label: s.label,
      oddMilli: cur.odds[s.id] ?? s.oddMilli,
    })),
  };
}

function toCard(e: ListRow, now: Date): EventCard {
  const sport = e.competition.sport;
  const status = eventStatusAt(
    { startsAt: e.startsAt, status: e.status, sportSlug: sport.slug },
    now,
  );
  const side = (role: "HOME" | "AWAY"): Side | null => {
    const p = e.participants.find((x) => x.role === role)?.participant;
    return p ? { id: p.id, name: p.name, shortName: p.shortName } : null;
  };
  const mainType = MAIN_MARKET[sport.slug];
  const main = e.markets.find((m) => m.type === mainType) ?? e.markets[0];
  const live = status === "LIVE" ? liveViewFor(e, now) : null;
  return {
    id: e.id,
    kind: e.kind,
    name: e.name,
    startsAt: e.startsAt,
    status,
    live,
    homeScore: live ? live.home : e.homeScore,
    awayScore: live ? live.away : e.awayScore,
    sport: { slug: sport.slug, name: sport.name },
    competition: { id: e.competition.id, slug: e.competition.slug, name: e.competition.name },
    home: side("HOME"),
    away: side("AWAY"),
    mainMarket: main ? toMarket(main, e, now) : null,
    marketCount: e._count.markets,
    runnerCount: e._count.runners,
    details: (e.details as Record<string, string | number> | null) ?? null,
  };
}

/** Só o mercado principal vem na lista: o resto fica para a página do evento. */
const listQuery = (where: Prisma.EventWhereInput, take: number) =>
  prisma.event.findMany({
    where,
    orderBy: { startsAt: "asc" },
    take,
    include: {
      ...listInclude,
      markets: {
        ...listInclude.markets,
        where: { status: { in: ["OPEN", "SUSPENDED"] } },
      },
    },
  });

function keepMainMarketOnly(rows: ListRow[]): ListRow[] {
  return rows.map((r) => {
    const mainType = MAIN_MARKET[r.competition.sport.slug];
    const main = r.markets.find((m) => m.type === mainType) ?? r.markets[0];
    return { ...r, markets: main ? [main] : [] };
  });
}

// ── Esportes e competições ──

export type SportNav = {
  slug: string;
  name: string;
  kind: "TEAM" | "INDIVIDUAL" | "RACING";
  live: number;
  upcoming: number;
};

export async function listSports(now: Date): Promise<SportNav[]> {
  const [sports, events] = await Promise.all([
    prisma.sport.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.event.findMany({
      where: {
        startsAt: { gte: new Date(now.getTime() - MAX_DURATION_MS) },
        status: { not: "CANCELLED" },
      },
      select: {
        startsAt: true,
        status: true,
        competition: { select: { sport: { select: { slug: true } } } },
      },
    }),
  ]);
  const count = new Map<string, { live: number; upcoming: number }>();
  for (const e of events) {
    const slug = e.competition.sport.slug;
    const st = eventStatusAt({ startsAt: e.startsAt, status: e.status, sportSlug: slug }, now);
    const c = count.get(slug) ?? { live: 0, upcoming: 0 };
    if (st === "LIVE") c.live++;
    if (st === "SCHEDULED") c.upcoming++;
    count.set(slug, c);
  }
  return sports.map((s) => ({
    slug: s.slug,
    name: s.name,
    kind: s.kind,
    ...(count.get(s.slug) ?? { live: 0, upcoming: 0 }),
  }));
}

/** Esportes com contagem no "agora" da requisição: menu lateral e faixa de chips dividem a mesma consulta. */
export const listSportsNow = cache(() => listSports(new Date()));

export async function getSport(slug: string) {
  return prisma.sport.findUnique({
    where: { slug },
    include: { competitions: { orderBy: [{ tier: "asc" }, { name: "asc" }] } },
  });
}

export async function getCompetition(sportSlug: string, slug: string) {
  return prisma.competition.findFirst({
    where: { slug, sport: { slug: sportSlug } },
    include: { sport: true },
  });
}

// ── Listas de eventos ──

/** Eventos ao vivo agora (opcionalmente de um esporte). */
export async function listLive(now: Date, opts: { sportSlug?: string; take?: number } = {}) {
  const rows = await listQuery(
    {
      startsAt: { gte: new Date(now.getTime() - MAX_DURATION_MS), lte: now },
      status: { not: "CANCELLED" },
      ...(opts.sportSlug && { competition: { sport: { slug: opts.sportSlug } } }),
    },
    500,
  );
  const cards = keepMainMarketOnly(rows)
    .map((r) => toCard(r, now))
    .filter((c) => c.status === "LIVE");
  return opts.take ? cards.slice(0, opts.take) : cards;
}

/** Próximos eventos, do mais perto ao mais longe. */
export async function listUpcoming(
  now: Date,
  opts: { sportSlug?: string; competitionId?: string; take?: number } = {},
) {
  const rows = await listQuery(
    {
      startsAt: { gt: now },
      status: { not: "CANCELLED" },
      ...(opts.sportSlug && { competition: { sport: { slug: opts.sportSlug } } }),
      ...(opts.competitionId && { competitionId: opts.competitionId }),
    },
    opts.take ?? 200,
  );
  return keepMainMarketOnly(rows).map((r) => toCard(r, now));
}

/**
 * Os próximos `take` jogos de cada esporte, para a visão geral. Uma consulta leve (id + esporte) escolhe os jogos e
 * uma consulta completa carrega só eles: com o pool de 1 conexão do banco local, 7 consultas completas em fila
 * levavam ~550 ms; assim, ~200 ms.
 */
export async function listUpcomingBySport(now: Date, take: number) {
  const light = await prisma.event.findMany({
    where: { startsAt: { gt: now }, status: { not: "CANCELLED" } },
    orderBy: { startsAt: "asc" },
    select: { id: true, competition: { select: { sport: { select: { slug: true } } } } },
  });
  const perSport = new Map<string, number>();
  const ids = light
    .filter((e) => {
      const slug = e.competition.sport.slug;
      const n = perSport.get(slug) ?? 0;
      perSport.set(slug, n + 1);
      return n < take;
    })
    .map((e) => e.id);
  const cards = await listByIds(now, ids); // já vem por horário
  const bySport = new Map<string, typeof cards>();
  for (const c of cards) bySport.set(c.sport.slug, [...(bySport.get(c.sport.slug) ?? []), c]);
  return bySport;
}

/** Resultados recentes de uma competição (encerrados pelo relógio). */
export async function listRecentResults(now: Date, competitionId: string, take = 10) {
  const rows = await prisma.event.findMany({
    where: { competitionId, startsAt: { lt: now }, homeScore: { not: null } },
    orderBy: { startsAt: "desc" },
    take,
    include: { ...listInclude, markets: { take: 0, include: { selections: true } } },
  });
  return rows.map((r) => toCard(r, now));
}

export async function listByIds(now: Date, ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await listQuery({ id: { in: ids } }, ids.length);
  return keepMainMarketOnly(rows).map((r) => toCard(r, now));
}

// ── Evento ──

export async function getEvent(id: string, now: Date) {
  const e = await prisma.event.findUnique({
    where: { id },
    include: {
      ...listInclude,
      runners: {
        orderBy: { number: "asc" },
        include: { horse: true, jockey: true, trainer: true },
      },
    },
  });
  if (!e) return null;
  const card = toCard(e, now);
  return {
    card,
    /** Ordem de chegada do páreo (números), só depois da largada: antes disso seria o resultado vazado. */
    raceOrder:
      e.kind === "RACE" && (card.status === "LIVE" || card.status === "FINISHED")
        ? raceOrderOf(e)
        : null,
    markets: e.markets.map((m) => toMarket(m, e, now)),
    runners: e.runners.map((r) => ({
      id: r.id,
      number: r.number,
      draw: r.draw,
      horse: r.horse.name,
      jockey: r.jockey?.name ?? null,
      trainer: r.trainer?.name ?? null,
      weightKg: r.weightGrams / 1000,
      form: r.form,
      scratched: r.scratched,
      finishPos: r.finishPos,
    })),
  };
}

function raceOrderOf(e: {
  simSeed: number;
  runners: {
    number: number;
    scratched: boolean;
    horse: { rating: number };
    jockey: { rating: number } | null;
  }[];
}): number[] | null {
  const runners = e.runners
    .filter((r) => !r.scratched)
    .map((r) => ({
      number: r.number,
      rating: runnerRating(r.horse.rating, r.jockey?.rating ?? null),
    }));
  if (!runners.length) return null;
  const o = finalOutcome({ sportSlug: "turfe", simSeed: e.simSeed, runners });
  return o.kind === "RACE" ? o.order : null;
}

export type EventDetail = NonNullable<Awaited<ReturnType<typeof getEvent>>>;
