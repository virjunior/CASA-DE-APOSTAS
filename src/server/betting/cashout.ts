/**
 * Cash out no servidor. A conta é do domínio (`domain/betting/cashout.ts`); aqui se leem as odds de agora pela mesma
 * porta do catálogo e do SSE (`currentMarketOdds`) e se grava tudo numa transação: CashOut, ledger e aposta.
 */
import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  cashOutValueCents,
  partialCashOut,
  type CashOutBet,
} from "@/server/domain/betting/cashout";
import type { LegResult } from "@/server/domain/betting/settle";
import { eventStatusAt } from "@/server/domain/events/status";
import { currentMarketOdds } from "@/server/live/live";
import { rebalanceMarkets, riskRules } from "@/server/risk/risk";
import { postEntry } from "@/server/wallet/wallet";

/** O que a conta do cash out precisa de cada perna (vai junto no `include` de quem lista apostas). */
export const cashOutLegInclude = {
  selection: {
    select: {
      id: true,
      result: true,
      market: {
        select: {
          id: true,
          type: true,
          lineX100: true,
          marginBps: true,
          status: true,
          selections: { select: { id: true, code: true, oddMilli: true, shiftBps: true } },
          event: {
            select: {
              id: true,
              simSeed: true,
              details: true,
              startsAt: true,
              status: true,
              competition: { select: { sport: { select: { slug: true } } } },
              participants: { select: { role: true, participant: { select: { rating: true } } } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.BetLegInclude;

type LegRow = Prisma.BetLegGetPayload<{ include: typeof cashOutLegInclude }>;
type BetRow = {
  kind: CashOutBet["kind"];
  systemSpec: string | null;
  stakeCents: number;
  cashedOutBps: number;
  status: string;
  legs: LegRow[];
};

/** Perna pronta para a tela: o navegador refaz a conta com as odds do SSE quando o evento está ao vivo. */
export type CashOutLegView = {
  eventId: string;
  marketId: string;
  selectionId: string;
  oddMilli: number;
  result: LegResult;
  currentOddMilli: number | null;
  marginBps: number;
  live: boolean;
};

export function cashOutLegs(legs: LegRow[], now: Date): CashOutLegView[] {
  return legs.map((l) => {
    const m = l.selection.market;
    const ev = m.event;
    const cur = currentMarketOdds(ev, m, now);
    const st = eventStatusAt(
      { startsAt: ev.startsAt, status: ev.status, sportSlug: ev.competition.sport.slug },
      now,
    );
    const result = l.selection.result as LegResult;
    return {
      eventId: ev.id,
      marketId: m.id,
      selectionId: l.selection.id,
      oddMilli: l.oddMilliAtPlacement,
      result,
      currentOddMilli: result === "PENDING" && cur.open ? (cur.odds[l.selection.id] ?? null) : null,
      marginBps: m.marginBps,
      live: st === "LIVE",
    };
  });
}

export function toCashOutBet(
  b: Omit<BetRow, "legs" | "status">,
  legs: CashOutLegView[],
): CashOutBet {
  return {
    kind: b.kind,
    systemSpec: b.systemSpec,
    stakeCents: b.stakeCents,
    cashedOutBps: b.cashedOutBps,
    legs: legs.map(({ oddMilli, result, currentOddMilli, marginBps }) => ({
      oddMilli,
      result,
      currentOddMilli,
      marginBps,
    })),
  };
}

export type CashOutResult =
  | { ok: true; amountCents: number; full: boolean }
  | { ok: false; code: "NOT_FOUND" | "UNAVAILABLE" | "CONFLICT" }
  | { ok: false; code: "VALUE_CHANGED"; valueCents: number | null };

/**
 * Encerra `fractionBps` do que resta da aposta. `seenValueCents` é o valor total que a pessoa viu na tela: se o de
 * agora for menor, nada é feito e a resposta traz o valor novo (igual ou maior passa).
 */
export async function cashOut(
  db: PrismaClient,
  userId: string,
  input: { betId: string; fractionBps: number; seenValueCents: number },
  now = new Date(),
): Promise<CashOutResult> {
  return db.$transaction(
    async (tx) => {
      const bet = await tx.bet.findFirst({
        where: { id: input.betId, userId },
        include: { legs: { include: cashOutLegInclude } },
      });
      if (!bet) return { ok: false, code: "NOT_FOUND" } as const;
      if (bet.status !== "OPEN") return { ok: false, code: "UNAVAILABLE" } as const;

      const domainBet = toCashOutBet(bet, cashOutLegs(bet.legs, now));
      const value = cashOutValueCents(domainBet);
      if (value === null || value < input.seenValueCents)
        return { ok: false, code: "VALUE_CHANGED", valueCents: value } as const;
      const r = partialCashOut(domainBet, input.fractionBps);
      if (!r) return { ok: false, code: "UNAVAILABLE" } as const;

      const previous = await tx.cashOut.aggregate({
        where: { betId: bet.id },
        _sum: { amountCents: true },
      });
      // Trava pela fração lida: dois encerramentos ao mesmo tempo, ou um encerramento e a liquidação, não passam juntos.
      const claimed = await tx.bet.updateMany({
        where: { id: bet.id, status: "OPEN", cashedOutBps: bet.cashedOutBps },
        data: {
          cashedOutBps: r.cashedOutBps,
          ...(r.full && {
            status: "CASHED_OUT",
            returnCents: (previous._sum.amountCents ?? 0) + r.amountCents,
            settledAt: now,
          }),
        },
      });
      if (claimed.count === 0) return { ok: false, code: "CONFLICT" } as const;

      const co = await tx.cashOut.create({
        data: {
          betId: bet.id,
          amountCents: r.amountCents,
          fractionBps: r.cashedOutBps - bet.cashedOutBps,
        },
      });
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId }, select: { id: true } });
      await postEntry(tx, {
        walletId: wallet.id,
        type: "CASHOUT",
        amountCents: r.amountCents,
        refType: "CashOut",
        refId: co.id,
      });
      // Menos dinheiro em jogo no mercado: o deslocamento da odd é refeito (fase 18).
      await rebalanceMarkets(
        tx,
        bet.legs.map((l) => l.selection.market.id),
        await riskRules(tx),
        now,
      );
      return { ok: true, amountCents: r.amountCents, full: r.full } as const;
    },
    { maxWait: 15_000, timeout: 15_000 },
  );
}
