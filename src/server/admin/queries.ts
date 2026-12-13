/** Leituras do admin. Quem chama já conferiu o acesso (`getAdmin`). */
import "server-only";
import type { CasinoGame } from "@/generated/prisma/client";
import { casinoEdgeBps } from "@/server/casino/casino";
import { prisma } from "@/server/db/prisma";
import { BLACKJACK_RTP_BPS } from "@/server/domain/casino/blackjack";
import { ROULETTE_RTP_BPS } from "@/server/domain/casino/roulette";
import { PLINKO_RTP_BPS } from "@/server/domain/casino/plinko";
import { SLOT_RTP_BPS } from "@/server/domain/casino/slot";
import {
  bySport,
  dailySeries,
  exposureBySelection,
  summarize,
  type SettledBet,
} from "@/server/domain/admin/metrics";
import { eventStatusAt, type LiveStatus } from "@/server/domain/events/status";
import { marketTitle, type MarketTypeName } from "@/lib/markets";
import { bookByOutcome } from "@/server/domain/risk/book";
import { marketLimitCents, riskProfile, type RiskProfile } from "@/server/domain/risk/limits";
import { applyShift, BOOK_MARKET_TYPES } from "@/server/domain/risk/move";
import { currentMarketOdds } from "@/server/live/live";
import { openSingles, riskRules } from "@/server/risk/risk";

const DAY = 86_400_000;

type TitleEvent = {
  name: string | null;
  competition: { name: string };
  participants: { role: string; participant: { name: string } }[];
};

export function eventTitle(e: TitleEvent): string {
  const home = e.participants.find((p) => p.role === "HOME")?.participant.name;
  const away = e.participants.find((p) => p.role === "AWAY")?.participant.name;
  if (home && away) return `${home} × ${away}`;
  return e.name ? `${e.name} · ${e.competition.name}` : e.competition.name;
}

const titleSelect = {
  name: true,
  competition: { select: { name: true, sport: { select: { slug: true, name: true } } } },
  participants: { select: { role: true, participant: { select: { name: true } } } },
} as const;

export async function dashboard(now: Date, days: number) {
  const from = new Date(now.getTime() - days * DAY);
  const rows = await prisma.bet.findMany({
    where: { settledAt: { gte: from }, status: { not: "OPEN" } },
    select: {
      kind: true,
      stakeCents: true,
      returnCents: true,
      status: true,
      settledAt: true,
      cashOuts: { select: { amountCents: true } },
      legs: {
        select: {
          selection: {
            select: {
              market: {
                select: {
                  marginBps: true,
                  event: {
                    select: { competition: { select: { sport: { select: { name: true } } } } },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  const bets: SettledBet[] = rows.map((b) => {
    const sports = new Set(b.legs.map((l) => l.selection.market.event.competition.sport.name));
    return {
      kind: b.kind,
      stakeCents: b.stakeCents,
      returnCents: b.returnCents ?? 0,
      status: b.status as SettledBet["status"],
      cashOutCents: b.cashOuts.reduce((a, c) => a + c.amountCents, 0),
      settledAt: b.settledAt!,
      sport: sports.size === 1 ? [...sports][0]! : "Vários esportes",
      legMarginsBps: b.legs.map((l) => l.selection.market.marginBps),
    };
  });
  const [open, users, newUsers] = await Promise.all([
    prisma.bet.aggregate({
      where: { status: "OPEN" },
      _count: true,
      _sum: { stakeCents: true },
    }),
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: from } } }),
  ]);
  return {
    summary: summarize(bets),
    series: dailySeries(bets, now, days),
    sports: bySport(bets),
    open: { count: open._count, stakeCents: open._sum.stakeCents ?? 0 },
    users: { total: users, new: newUsers },
  };
}

export type EventFilter = "proximos" | "ao-vivo" | "encerrados";

export async function listEvents(filter: EventFilter, q: string, now: Date) {
  const where =
    filter === "proximos"
      ? { startsAt: { gt: now } }
      : filter === "ao-vivo"
        ? { startsAt: { lte: now, gt: new Date(now.getTime() - 3 * 60 * 60_000) } }
        : { startsAt: { lte: now } };
  const rows = await prisma.event.findMany({
    where: {
      ...where,
      ...(q && {
        OR: [
          { name: { contains: q, mode: "insensitive" as const } },
          { competition: { name: { contains: q, mode: "insensitive" as const } } },
          {
            participants: {
              some: { participant: { name: { contains: q, mode: "insensitive" as const } } },
            },
          },
        ],
      }),
    },
    orderBy: { startsAt: filter === "proximos" ? "asc" : "desc" },
    take: 40,
    select: {
      id: true,
      startsAt: true,
      status: true,
      ...titleSelect,
      markets: { select: { status: true } },
      _count: { select: { markets: true } },
    },
  });
  return rows
    .map((e) => {
      const live = eventStatusAt(
        {
          startsAt: e.startsAt,
          status: e.status as LiveStatus,
          sportSlug: e.competition.sport.slug,
        },
        now,
      );
      return {
        id: e.id,
        title: eventTitle(e),
        sport: e.competition.sport.name,
        competition: e.competition.name,
        startsAt: e.startsAt,
        status: live,
        stored: e.status,
        markets: e._count.markets,
        suspended: e.markets.filter((m) => m.status === "SUSPENDED").length,
        open: e.markets.filter((m) => m.status === "OPEN").length,
      };
    })
    .filter((e) => filter !== "ao-vivo" || e.status === "LIVE");
}

/**
 * Cash out parcial de aposta que depois foi liquidada: o `returnCents` dela guarda só o resto (o que a parte ainda
 * aberta pagou), então o dinheiro do encerramento precisa entrar à parte. No encerramento total
 * (CASHED_OUT) o `returnCents` já é a soma dos cash outs.
 */
async function partialCashOuts(from: Date, userIds?: string[]) {
  const rows = await prisma.cashOut.findMany({
    where: {
      bet: {
        settledAt: { gte: from },
        status: { not: "CASHED_OUT" },
        ...(userIds && { userId: { in: userIds } }),
      },
    },
    select: { amountCents: true, bet: { select: { userId: true } } },
  });
  const out = new Map<string, number>();
  for (const r of rows) out.set(r.bet.userId, (out.get(r.bet.userId) ?? 0) + r.amountCents);
  return out;
}

/** `byEmail: false` (admin demo, D38): busca só pelo nome, para a busca não confirmar se um e-mail tem conta. */
export async function listUsers(q: string, now: Date, byEmail = true) {
  const from = new Date(now.getTime() - 30 * DAY);
  const users = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            ...(byEmail ? [{ email: { contains: q, mode: "insensitive" as const } }] : []),
          ],
        }
      : {},
    orderBy: { createdAt: "desc" },
    take: 40,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      wallet: { select: { balanceCents: true } },
      responsible: { select: { selfExcludedUntil: true } },
      _count: { select: { bets: true } },
    },
  });
  const ids = users.map((u) => u.id);
  const results = await prisma.bet.groupBy({
    by: ["userId"],
    where: { userId: { in: ids }, settledAt: { gte: from } },
    _sum: { stakeCents: true, returnCents: true },
  });
  const partial = await partialCashOuts(from, ids);
  const net = new Map(
    results.map((r) => [
      r.userId,
      (r._sum.returnCents ?? 0) + (partial.get(r.userId) ?? 0) - (r._sum.stakeCents ?? 0),
    ]),
  );
  return users.map((u) => ({
    ...u,
    balanceCents: u.wallet?.balanceCents ?? 0,
    excluded: Boolean(u.responsible?.selfExcludedUntil && u.responsible.selfExcludedUntil > now),
    net30Cents: net.get(u.id) ?? 0,
  }));
}

export async function risk(now: Date) {
  const open = await prisma.bet.findMany({
    where: { status: "OPEN" },
    select: {
      potentialReturnCents: true,
      cashedOutBps: true,
      legs: { select: { selectionId: true } },
    },
  });
  const exposure = exposureBySelection(
    open.map((b) => ({
      potentialReturnCents: b.potentialReturnCents,
      cashedOutBps: b.cashedOutBps,
      selectionIds: b.legs.map((l) => l.selectionId),
    })),
  );
  const top = [...exposure.entries()]
    .sort((a, b) => b[1].liabilityCents - a[1].liabilityCents)
    .slice(0, 12);
  const selections = await prisma.selection.findMany({
    where: { id: { in: top.map(([id]) => id) } },
    select: {
      id: true,
      label: true,
      oddMilli: true,
      shiftBps: true,
      market: {
        select: {
          type: true,
          lineX100: true,
          event: { select: { id: true, startsAt: true, ...titleSelect } },
        },
      },
    },
  });
  const byId = new Map(selections.map((s) => [s.id, s]));
  const totalLiability = open.reduce(
    (a, b) => a + Math.floor((b.potentialReturnCents * (10_000 - b.cashedOutBps)) / 10_000),
    0,
  );
  const syncs = await prisma.providerSync.findMany({ orderBy: { fetchedAt: "desc" }, take: 20 });
  const since = new Date(now.getTime() - 30 * DAY);
  const winners = await prisma.bet.groupBy({
    by: ["userId"],
    where: { settledAt: { gte: since } },
    _sum: { stakeCents: true, returnCents: true },
  });
  const partial = await partialCashOuts(since);
  const topWinners = winners
    .map((w) => ({
      userId: w.userId,
      netCents: (w._sum.returnCents ?? 0) + (partial.get(w.userId) ?? 0) - (w._sum.stakeCents ?? 0),
    }))
    .filter((w) => w.netCents > 0)
    .sort((a, b) => b.netCents - a.netCents)
    .slice(0, 5);
  const names = await prisma.user.findMany({
    where: { id: { in: topWinners.map((w) => w.userId) } },
    select: { id: true, name: true, email: true },
  });
  const nameOf = new Map(names.map((n) => [n.id, n]));

  return {
    openBets: open.length,
    totalLiabilityCents: totalLiability,
    exposure: top.flatMap(([id, e]) => {
      const s = byId.get(id);
      if (!s) return [];
      return [
        {
          selectionId: id,
          label: s.label,
          oddMilli: applyShift(s.oddMilli, s.shiftBps),
          market: marketTitle(s.market.type, s.market.lineX100),
          eventId: s.market.event.id,
          event: eventTitle(s.market.event),
          startsAt: s.market.event.startsAt,
          ...e,
        },
      ];
    }),
    syncs,
    winners: topWinners.map((w) => ({ ...w, user: nameOf.get(w.userId) ?? null })),
  };
}

export async function listAudit(take = 60) {
  return prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: { actor: { select: { name: true, email: true } } },
  });
}

export async function houseMarginBps(): Promise<number> {
  const s = await prisma.setting.findUnique({ where: { key: "houseMarginBps" } });
  return typeof s?.value === "number" ? s.value : 600;
}

const CASINO_ORDER: { game: CasinoGame; name: string }[] = [
  { game: "ROULETTE", name: "Roleta" },
  { game: "BLACKJACK", name: "Blackjack" },
  { game: "CRASH", name: "Crash" },
  { game: "MINES", name: "Mines" },
  { game: "SLOT", name: "Caça-níquel" },
  { game: "PLINKO", name: "Plinko" },
];

/**
 * GGR e RTP do cassino por jogo (D37), só rodadas encerradas no período. Teórico: roleta 36/37, blackjack com a
 * estratégia básica (medido, D32), crash e mines pela margem atual (as rodadas antigas guardam a delas) e
 * caça-níquel e plinko pela tabela fixa (D39, D41; plinko é a média das nove mesas).
 */
export async function casinoDashboard(now: Date, days: number) {
  const from = new Date(now.getTime() - days * DAY);
  const [rows, open, edge] = await Promise.all([
    prisma.casinoRound.groupBy({
      by: ["game"],
      where: { open: false, settledAt: { gte: from } },
      _count: true,
      _sum: { stakeCents: true, payoutCents: true },
    }),
    prisma.casinoRound.aggregate({
      where: { open: true },
      _count: true,
      _sum: { stakeCents: true },
    }),
    casinoEdgeBps(prisma),
  ]);
  const theory: Record<CasinoGame, number> = {
    ROULETTE: ROULETTE_RTP_BPS,
    BLACKJACK: BLACKJACK_RTP_BPS,
    CRASH: 10_000 - edge,
    MINES: 10_000 - edge,
    SLOT: SLOT_RTP_BPS,
    PLINKO: PLINKO_RTP_BPS,
  };
  const games = CASINO_ORDER.map(({ game, name }) => {
    const r = rows.find((x) => x.game === game);
    const handleCents = r?._sum.stakeCents ?? 0;
    const paidCents = r?._sum.payoutCents ?? 0;
    return {
      game,
      name,
      count: r?._count ?? 0,
      handleCents,
      paidCents,
      ggrCents: handleCents - paidCents,
      rtpBps: handleCents ? Math.round((paidCents * 10_000) / handleCents) : null,
      theoryBps: theory[game],
    };
  });
  const handleCents = games.reduce((a, g) => a + g.handleCents, 0);
  const paidCents = games.reduce((a, g) => a + g.paidCents, 0);
  return {
    games,
    total: {
      count: games.reduce((a, g) => a + g.count, 0),
      handleCents,
      paidCents,
      ggrCents: handleCents - paidCents,
      rtpBps: handleCents ? Math.round((paidCents * 10_000) / handleCents) : null,
    },
    open: { count: open._count, stakeCents: open._sum.stakeCents ?? 0 },
    edgeBps: edge,
  };
}

/**
 * Livro por desfecho (fase 18, D45): para os mercados com apostas simples abertas, quanto a casa ganha ou perde
 * em cada resultado. Os piores primeiro.
 */
export async function riskBook(now: Date, take = 8) {
  const legs = await prisma.betLeg.findMany({
    where: {
      bet: { kind: "SINGLE", status: "OPEN" },
      selection: { market: { type: { in: BOOK_MARKET_TYPES as MarketTypeName[] } } },
    },
    select: { selection: { select: { marketId: true } } },
  });
  const marketIds = [...new Set(legs.map((l) => l.selection.marketId))];
  if (!marketIds.length) return [];
  const markets = await prisma.market.findMany({
    where: { id: { in: marketIds } },
    select: {
      id: true,
      type: true,
      lineX100: true,
      marginBps: true,
      status: true,
      selections: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, code: true, label: true, oddMilli: true, shiftBps: true },
      },
      event: {
        select: {
          id: true,
          simSeed: true,
          details: true,
          startsAt: true,
          status: true,
          ...titleSelect,
          participants: {
            select: { role: true, participant: { select: { name: true, rating: true } } },
          },
        },
      },
    },
  });
  const books = [];
  for (const m of markets) {
    const ids = m.selections.map((s) => s.id);
    const book = bookByOutcome(ids, await openSingles(prisma, ids));
    const cur = currentMarketOdds(m.event, m, now);
    books.push({
      marketId: m.id,
      market: marketTitle(m.type as MarketTypeName, m.lineX100),
      eventId: m.event.id,
      event: eventTitle(m.event),
      startsAt: m.event.startsAt,
      handleCents: book.handleCents,
      worstNetCents: book.worstNetCents,
      outcomes: book.outcomes.map((o) => {
        const s = m.selections.find((x) => x.id === o.selectionId)!;
        return {
          ...o,
          label: s.label,
          oddMilli: cur.odds[s.id] ?? s.oddMilli,
          shiftBps: s.shiftBps,
        };
      }),
    });
  }
  return books.sort((a, b) => a.worstNetCents - b.worstNetCents).slice(0, take);
}

/** Apostadores com o limite cortado pelo perfil (fase 18), e as regras em vigor. */
export async function riskProfiles(now: Date) {
  const rules = await riskRules(prisma);
  const since = new Date(now.getTime() - rules.profileWindowDays * DAY);
  const rows = await prisma.bet.groupBy({
    by: ["userId"],
    where: { settledAt: { gte: since } },
    _count: true,
    _sum: { stakeCents: true, returnCents: true },
  });
  const partial = await partialCashOuts(since);
  const flagged: { userId: string; profile: RiskProfile; bets: number; limitCents: number }[] = [];
  for (const r of rows) {
    const staked = r._sum.stakeCents ?? 0;
    const profile = riskProfile(
      {
        settledBets: r._count,
        stakedCents: staked,
        netCents: (r._sum.returnCents ?? 0) + (partial.get(r.userId) ?? 0) - staked,
      },
      rules,
    );
    if (profile.tier !== "NORMAL")
      flagged.push({
        userId: r.userId,
        profile,
        bets: r._count,
        limitCents: marketLimitCents(rules, profile),
      });
  }
  flagged.sort((a, b) => b.profile.roiBps - a.profile.roiBps);
  const top = flagged.slice(0, 10);
  const names = await prisma.user.findMany({
    where: { id: { in: top.map((f) => f.userId) } },
    select: { id: true, name: true, email: true },
  });
  const nameOf = new Map(names.map((n) => [n.id, n]));
  return { rules, flagged: top.map((f) => ({ ...f, user: nameOf.get(f.userId) ?? null })) };
}
