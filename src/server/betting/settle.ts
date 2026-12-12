/**
 * Liquidação no banco. Roda "sob demanda" (ao montar o cabeçalho de quem está logado e em /apostas) e por cron
 * (`/api/cron/settle`). Pode rodar duas vezes ao mesmo tempo sem pagar em dobro: cada escrita tem a condição de
 * ainda estar pendente/aberta no próprio UPDATE.
 */
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { remainingReturnCents } from "@/server/domain/betting/cashout";
import {
  settleBet,
  settleSelection,
  type LegResult,
  type MatchExtras,
} from "@/server/domain/betting/settle";
import { goalScorers, mmaMethod, squadFor } from "@/server/domain/odds/advanced";
import { isRealEvent, timelineFor, type LiveEventLike } from "@/server/live/live";
import { finalOutcome, type Outcome } from "@/server/domain/events/outcome";
import { eventStatusAt, type SportSlug } from "@/server/domain/events/status";
import { runnerRating } from "@/server/domain/odds/markets";
import { formatCredits } from "@/lib/format";
import { notify, type NotificationInput } from "@/server/notifications/notifications";
import { postEntry } from "@/server/wallet/wallet";

const TX = { maxWait: 15_000, timeout: 15_000 };

export type SettleReport = { events: number; bets: number };

/**
 * Resolve os eventos encerrados (pelo relógio) que têm apostas em aberto e liquida as apostas que dá para liquidar.
 * Com `userId`, só olha as apostas dessa pessoa: é o que roda a cada página, então precisa ser barato.
 */
export async function settleDue(
  db: PrismaClient,
  now: Date,
  opts: { userId?: string } = {},
): Promise<SettleReport> {
  const openBet = { status: "OPEN" as const, ...(opts.userId && { userId: opts.userId }) };

  const events = await db.event.findMany({
    where: {
      startsAt: { lt: now },
      markets: {
        some: { selections: { some: { result: "PENDING", legs: { some: { bet: openBet } } } } },
      },
    },
    include: {
      competition: { select: { sport: { select: { slug: true } } } },
      participants: {
        select: { role: true, participantId: true, participant: { select: { rating: true } } },
      },
      runners: {
        select: { id: true, number: true, scratched: true, horse: true, jockey: true },
      },
      markets: { include: { selections: { where: { result: "PENDING" } } } },
    },
  });

  let settledEvents = 0;
  for (const ev of events) {
    const sportSlug = ev.competition.sport.slug as SportSlug;
    if (isRealEvent(ev)) {
      // Jogo real: só o resultado oficial (providers) liquida; cancelado ou sem resultado no prazo, tudo anulado.
      if (ev.status === "CANCELLED") {
        await voidEvent(db, ev.markets);
        settledEvents++;
        continue;
      }
      if (ev.status !== "FINISHED" || ev.homeScore === null || ev.awayScore === null) continue;
    } else if (
      eventStatusAt({ startsAt: ev.startsAt, status: ev.status, sportSlug }, now) !== "FINISHED"
    )
      continue;
    const outcome: Outcome | null = isRealEvent(ev)
      ? { kind: "MATCH", home: ev.homeScore!, away: ev.awayScore! }
      : outcomeOf(ev, sportSlug);
    if (!outcome) continue;
    const extras = outcome.kind === "MATCH" ? matchExtras(ev, sportSlug, outcome) : {};

    await db.$transaction(async (tx) => {
      if (outcome.kind === "MATCH") {
        await tx.event.update({
          where: { id: ev.id },
          data: { status: "FINISHED", homeScore: outcome.home, awayScore: outcome.away },
        });
      } else {
        await tx.event.update({ where: { id: ev.id }, data: { status: "FINISHED" } });
        for (const r of ev.runners) {
          const pos = outcome.order.indexOf(r.number);
          await tx.raceRunner.update({
            where: { id: r.id },
            data: { finishPos: pos < 0 ? null : pos + 1 },
          });
        }
      }
      for (const m of ev.markets) {
        let allDone = true;
        for (const s of m.selections) {
          const result = settleSelection(m, s.code, outcome, extras);
          if (!result) {
            allDone = false;
            continue;
          }
          await tx.selection.updateMany({
            where: { id: s.id, result: "PENDING" },
            data: { result },
          });
        }
        if (allDone) await tx.market.update({ where: { id: m.id }, data: { status: "SETTLED" } });
      }
    }, TX);
    settledEvents++;
  }

  // Apostas abertas com alguma perna cuja seleção já tem resultado.
  const bets = await db.bet.findMany({
    where: { ...openBet, legs: { some: { selection: { result: { not: "PENDING" } } } } },
    include: { legs: { include: { selection: { select: { result: true } } } } },
  });

  let settledBets = 0;
  for (const bet of bets) {
    const legs = bet.legs.map((l) => ({
      id: l.id,
      oddMilli: l.oddMilliAtPlacement,
      result: l.selection.result as LegResult,
      stored: l.result as LegResult,
    }));
    const full = settleBet({
      kind: bet.kind,
      systemSpec: bet.systemSpec,
      combinedOddMilli: bet.combinedOddMilli,
      stakeCents: bet.stakeCents,
      legs,
    });
    // Parte encerrada por cash out já foi paga: liquida só o que ficou em jogo.
    const settlement = full && {
      ...full,
      returnCents: remainingReturnCents(full.returnCents, bet.cashedOutBps),
    };

    const done = await db.$transaction(async (tx) => {
      for (const l of legs)
        if (l.result !== l.stored)
          await tx.betLeg.update({ where: { id: l.id }, data: { result: l.result } });
      if (!settlement) return false;

      const claimed = await tx.bet.updateMany({
        // Mesmo `cashedOutBps` que foi lido: um cash out no meio do caminho faz esta volta desistir.
        where: { id: bet.id, status: "OPEN", cashedOutBps: bet.cashedOutBps },
        data: { status: settlement.status, returnCents: settlement.returnCents, settledAt: now },
      });
      if (claimed.count === 0) return false; // outra execução chegou antes
      if (settlement.returnCents > 0) {
        const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId: bet.userId } });
        await postEntry(tx, {
          walletId: wallet.id,
          type: settlement.status === "WON" ? "PAYOUT" : "REFUND",
          amountCents: settlement.returnCents,
          refType: "Bet",
          refId: bet.id,
        });
      }
      await notify(tx, bet.userId, settledNotice(settlement.status, settlement.returnCents));
      return true;
    }, TX);
    if (done) settledBets++;
  }

  return { events: settledEvents, bets: settledBets };
}

function settledNotice(status: string, returnCents: number): NotificationInput {
  const amount = `${formatCredits(returnCents)} créditos`;
  const base = { type: "BET_SETTLED" as const, href: "/apostas?situacao=resolvidas" };
  if (status === "WON") return { ...base, title: "Aposta ganha", body: `Você recebeu ${amount}.` };
  if (status === "VOID")
    return { ...base, title: "Aposta anulada", body: `O valor voltou para o saldo: ${amount}.` };
  return {
    ...base,
    title: "Aposta perdida",
    body:
      returnCents > 0
        ? `Parte das combinações acertou: você recebeu ${amount}.`
        : "Não foi desta vez.",
  };
}

type EventForOutcome = {
  simSeed: number;
  participants: { role: string; participant: { rating: number } }[];
  runners: {
    number: number;
    scratched: boolean;
    horse: { rating: number };
    jockey: { rating: number } | null;
  }[];
};

/** Resultado final do evento a partir da semente e das forças gravadas (as mesmas que geraram as odds). */
async function voidEvent(
  db: PrismaClient,
  markets: { id: string; selections: { id: string }[] }[],
) {
  await db.$transaction(async (tx) => {
    for (const m of markets) {
      await tx.selection.updateMany({
        where: { marketId: m.id, result: "PENDING" },
        data: { result: "VOID" },
      });
      await tx.market.update({ where: { id: m.id }, data: { status: "VOID" } });
    }
  }, TX);
}

export function outcomeOf(ev: EventForOutcome, sportSlug: SportSlug): Outcome | null {
  if (sportSlug === "turfe") {
    const runners = ev.runners
      .filter((r) => !r.scratched)
      .map((r) => ({
        number: r.number,
        rating: runnerRating(r.horse.rating, r.jockey?.rating ?? null),
      }));
    return runners.length ? finalOutcome({ sportSlug, simSeed: ev.simSeed, runners }) : null;
  }
  const rating = (role: string) => ev.participants.find((p) => p.role === role)?.participant.rating;
  const homeRating = rating("HOME");
  const awayRating = rating("AWAY");
  if (homeRating === undefined || awayRating === undefined) return null;
  return finalOutcome({ sportSlug, simSeed: ev.simSeed, homeRating, awayRating });
}

/**
 * O que a liquidação precisa além do placar, tudo da semente: escanteios e cartões contados na linha do tempo do
 * ao vivo (a mesma que a tela mostrou), quem marcou os gols e como acabou a luta.
 */
export function matchExtras(
  ev: Omit<LiveEventLike, "participants"> & {
    participants: { role: string; participantId: string; participant: { rating: number } }[];
  },
  sportSlug: SportSlug,
  outcome: { home: number; away: number },
): MatchExtras {
  if (sportSlug === "mma") return { method: mmaMethod(ev.simSeed) };
  if (sportSlug !== "futebol") return {};
  const t = timelineFor(ev);
  const count = (...types: string[]) =>
    t ? t.incidents.filter((i) => types.includes(i.type)).length : undefined;
  const team = (role: string) => ev.participants.find((p) => p.role === role)?.participantId;
  const home = team("HOME");
  const away = team("AWAY");
  const scorers = new Set<string>();
  if (home && away) {
    for (const [id, goals, side] of [
      [home, outcome.home, "HOME"],
      [away, outcome.away, "AWAY"],
    ] as const)
      for (const c of goalScorers(ev.simSeed, goals, squadFor(id), side)) if (c) scorers.add(c);
  }
  return {
    corners: count("CORNER"),
    cards: count("YELLOW_CARD", "RED_CARD"),
    ...(home && away && { scorers }),
  };
}
