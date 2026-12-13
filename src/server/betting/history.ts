/** Leituras de "Minhas apostas" e do extrato. Sempre filtradas pelo dono: nenhuma consulta aceita outro userId. */
import "server-only";
import type { LedgerType, Prisma } from "@/generated/prisma/client";
import type { MarketTypeName } from "@/lib/markets";
import { prisma } from "@/server/db/prisma";
import { cashOutLegInclude, cashOutLegs } from "./cashout";

export const BET_STATUS_FILTERS = ["abertas", "resolvidas", "todas"] as const;
export const BET_KIND_FILTERS = ["todos", "simples", "multipla", "sistema", "criar"] as const;
export const PERIOD_FILTERS = ["7d", "30d", "tudo"] as const;
export type BetStatusFilter = (typeof BET_STATUS_FILTERS)[number];
export type BetKindFilter = (typeof BET_KIND_FILTERS)[number];
export type PeriodFilter = (typeof PERIOD_FILTERS)[number];

const DAY = 86_400_000;

export function periodStart(period: PeriodFilter, now: Date): Date | undefined {
  if (period === "7d") return new Date(now.getTime() - 7 * DAY);
  if (period === "30d") return new Date(now.getTime() - 30 * DAY);
  return undefined;
}

const KIND: Record<
  Exclude<BetKindFilter, "todos">,
  "SINGLE" | "MULTIPLE" | "SYSTEM" | "BUILDER"
> = {
  simples: "SINGLE",
  multipla: "MULTIPLE",
  sistema: "SYSTEM",
  criar: "BUILDER",
};

export async function listBets(
  userId: string,
  f: { status: BetStatusFilter; kind: BetKindFilter; period: PeriodFilter; limit: number },
  now: Date,
) {
  const since = periodStart(f.period, now);
  const where: Prisma.BetWhereInput = {
    userId,
    ...(f.status === "abertas" && { status: { in: ["OPEN", "PARTIAL_CASHED"] } }),
    ...(f.status === "resolvidas" && { status: { notIn: ["OPEN", "PARTIAL_CASHED"] } }),
    ...(f.kind !== "todos" && { kind: KIND[f.kind] }),
    ...(since && { placedAt: { gte: since } }),
  };
  const rows = await prisma.bet.findMany({
    where,
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    take: f.limit + 1,
    include: {
      cashOuts: { select: { amountCents: true } },
      legs: {
        include: {
          ...cashOutLegInclude,
          selection: {
            select: {
              ...cashOutLegInclude.selection.select,
              label: true,
              market: {
                select: {
                  ...cashOutLegInclude.selection.select.market.select,
                  event: {
                    select: {
                      ...cashOutLegInclude.selection.select.market.select.event.select,
                      name: true,
                      startsAt: true,
                      homeScore: true,
                      awayScore: true,
                      competition: { select: { name: true, sport: { select: { slug: true } } } },
                      participants: {
                        where: { role: { in: ["HOME", "AWAY"] } },
                        select: {
                          role: true,
                          participant: { select: { name: true, rating: true } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  return {
    hasMore: rows.length > f.limit,
    bets: rows.slice(0, f.limit).map((b) => ({
      id: b.id,
      kind: b.kind,
      systemSpec: b.systemSpec,
      combinedOddMilli: b.combinedOddMilli,
      status: b.status,
      stakeCents: b.stakeCents,
      potentialReturnCents: b.potentialReturnCents,
      returnCents: b.returnCents,
      cashedOutBps: b.cashedOutBps,
      cashedOutCents: b.cashOuts.reduce((sum, c) => sum + c.amountCents, 0),
      /** Pernas para a conta do cash out; só em aposta aberta. */
      cashOutLegs: b.status === "OPEN" ? cashOutLegs(b.legs, now) : null,
      placedAt: b.placedAt,
      settledAt: b.settledAt,
      legs: b.legs.map((l) => {
        const m = l.selection.market;
        const e = m.event;
        const side = (role: string) =>
          e.participants.find((p) => p.role === role)?.participant.name;
        const home = side("HOME");
        const away = side("AWAY");
        return {
          id: l.id,
          label: l.selection.label,
          marketType: m.type as MarketTypeName,
          lineX100: m.lineX100,
          oddMilli: l.oddMilliAtPlacement,
          result: l.result,
          event: {
            id: e.id,
            title:
              home && away
                ? `${home} x ${away}`
                : e.name
                  ? `${e.name} · ${e.competition.name}`
                  : e.competition.name,
            startsAt: e.startsAt,
            score:
              e.homeScore !== null && e.awayScore !== null ? `${e.homeScore}-${e.awayScore}` : null,
          },
        };
      }),
    })),
  };
}

export type BetView = Awaited<ReturnType<typeof listBets>>["bets"][number];

export const LEDGER_FILTERS = ["tudo", "apostas", "premios", "bonus", "pix"] as const;
export type LedgerFilter = (typeof LEDGER_FILTERS)[number];

const LEDGER_TYPES: Record<Exclude<LedgerFilter, "tudo">, LedgerType[]> = {
  apostas: ["STAKE"],
  premios: ["PAYOUT", "CASHOUT", "REFUND"],
  bonus: ["DEPOSIT_DEMO", "ADJUST"],
  pix: ["DEPOSIT_PIX", "WITHDRAWAL", "WITHDRAWAL_REVERSAL"],
};

export async function listLedger(
  userId: string,
  f: { type: LedgerFilter; period: PeriodFilter; limit: number },
  now: Date,
) {
  const since = periodStart(f.period, now);
  const rows = await prisma.ledgerEntry.findMany({
    where: {
      wallet: { userId },
      ...(f.type !== "tudo" && { type: { in: LEDGER_TYPES[f.type] } }),
      ...(since && { createdAt: { gte: since } }),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: f.limit + 1,
  });
  return { hasMore: rows.length > f.limit, entries: rows.slice(0, f.limit) };
}
