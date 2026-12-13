/**
 * Risco ativo no banco (fase 18, D45): lê as regras, calcula o perfil do apostador, confere os limites da casa
 * ao apostar e recalcula o deslocamento das odds depois de cada aposta ou cash out.
 */
import "server-only";
import type { MarketTypeName } from "@/lib/markets";
import { marketTitle } from "@/lib/markets";
import { bookByOutcome } from "@/server/domain/risk/book";
import {
  checkMarketLimit,
  checkSelectionLimit,
  marketLimitCents,
  riskProfile,
  type RiskBlock,
  type RiskProfile,
} from "@/server/domain/risk/limits";
import { BOOK_MARKET_TYPES, oddShifts } from "@/server/domain/risk/move";
import { parseRiskRules, RISK_RULES_KEY, type RiskRules } from "@/server/domain/risk/rules";
import { modelMarketOdds } from "@/server/live/live";
import type { Tx } from "@/server/wallet/wallet";

const DAY = 86_400_000;

export async function riskRules(db: Pick<Tx, "setting">): Promise<RiskRules> {
  const s = await db.setting.findUnique({ where: { key: RISK_RULES_KEY } });
  return parseRiskRules(s?.value);
}

/** Resultado do apostador na janela: retornos + cash outs parciais − apostado (mesma conta do admin). */
export async function profileFor(
  db: Pick<Tx, "bet" | "cashOut">,
  userId: string,
  rules: RiskRules,
  now: Date,
): Promise<RiskProfile> {
  const since = new Date(now.getTime() - rules.profileWindowDays * DAY);
  const agg = await db.bet.aggregate({
    where: { userId, settledAt: { gte: since } },
    _count: true,
    _sum: { stakeCents: true, returnCents: true },
  });
  const partial = await db.cashOut.aggregate({
    where: { bet: { userId, settledAt: { gte: since }, status: { not: "CASHED_OUT" } } },
    _sum: { amountCents: true },
  });
  const staked = agg._sum.stakeCents ?? 0;
  return riskProfile(
    {
      settledBets: agg._count,
      stakedCents: staked,
      netCents: (agg._sum.returnCents ?? 0) + (partial._sum.amountCents ?? 0) - staked,
    },
    rules,
  );
}

/** O que a aposta nova põe em cada seleção (para os limites). */
export type DraftForRisk = {
  kind: "SINGLE" | "MULTIPLE" | "SYSTEM" | "BUILDER";
  stakeCents: number;
  potentialReturnCents: number;
  selectionIds: string[];
};

type SelInfo = {
  id: string;
  label: string;
  marketId: string;
  type: string;
  lineX100: number | null;
};

/**
 * Confere os limites da casa dentro da transação da aposta (depois de travar a carteira, então duas apostas do
 * mesmo usuário não passam juntas pelo limite do mercado).
 */
export async function checkRiskLimits(
  tx: Tx,
  userId: string,
  drafts: readonly DraftForRisk[],
  sels: readonly SelInfo[],
  rules: RiskRules,
  now: Date,
): Promise<RiskBlock | null> {
  const byId = new Map(sels.map((s) => [s.id, s]));
  const profile = await profileFor(tx, userId, rules, now);
  const limit = marketLimitCents(rules, profile);

  // Por mercado: o que o apostador já pôs (aposta com alguma perna nele) + o novo.
  const newByMarket = new Map<string, number>();
  for (const d of drafts) {
    for (const m of new Set(d.selectionIds.map((id) => byId.get(id)!.marketId))) {
      newByMarket.set(m, (newByMarket.get(m) ?? 0) + d.stakeCents);
    }
  }
  for (const [marketId, add] of newByMarket) {
    const already = await tx.bet.aggregate({
      where: { userId, legs: { some: { selection: { marketId } } } },
      _sum: { stakeCents: true },
    });
    const s = sels.find((x) => x.marketId === marketId)!;
    const block = checkMarketLimit(
      already._sum.stakeCents ?? 0,
      add,
      limit,
      marketTitle(s.type as MarketTypeName, s.lineX100),
    );
    if (block) return block;
  }

  // Por seleção: o pagamento das simples abertas + o das simples novas.
  const newBySel = new Map<string, number>();
  for (const d of drafts) {
    if (d.kind !== "SINGLE") continue;
    const id = d.selectionIds[0]!;
    newBySel.set(id, (newBySel.get(id) ?? 0) + d.potentialReturnCents);
  }
  for (const [selectionId, add] of newBySel) {
    const open = await tx.bet.findMany({
      where: { kind: "SINGLE", status: "OPEN", legs: { some: { selectionId } } },
      select: { potentialReturnCents: true, cashedOutBps: true },
    });
    const liability = open.reduce(
      (a, b) => a + Math.floor((b.potentialReturnCents * (10_000 - b.cashedOutBps)) / 10_000),
      0,
    );
    const block = checkSelectionLimit(
      liability,
      add,
      rules.maxLiabilityPerSelectionCents,
      byId.get(selectionId)!.label,
    );
    if (block) return block;
  }
  return null;
}

const marketSelect = {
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
} as const;

/** Apostas simples abertas dos mercados, por seleção (a base do livro e do movimento). */
export async function openSingles(db: Pick<Tx, "bet">, selectionIds: string[]) {
  const bets = await db.bet.findMany({
    where: {
      kind: "SINGLE",
      status: "OPEN",
      legs: { some: { selectionId: { in: selectionIds } } },
    },
    select: {
      stakeCents: true,
      potentialReturnCents: true,
      cashedOutBps: true,
      legs: { select: { selectionId: true } },
    },
  });
  return bets.map((b) => ({
    selectionId: b.legs[0]!.selectionId,
    stakeCents: b.stakeCents,
    potentialReturnCents: b.potentialReturnCents,
    cashedOutBps: b.cashedOutBps,
  }));
}

/**
 * Recalcula o deslocamento das odds dos mercados (só os de resultados que se excluem). Roda dentro da transação
 * da aposta ou do cash out: a próxima pessoa já vê a odd nova.
 */
export async function rebalanceMarkets(
  tx: Tx,
  marketIds: readonly string[],
  rules: RiskRules,
  now: Date,
): Promise<void> {
  if (!marketIds.length) return;
  const markets = await tx.market.findMany({
    where: {
      id: { in: [...new Set(marketIds)] },
      type: { in: BOOK_MARKET_TYPES as MarketTypeName[] },
    },
    select: marketSelect,
  });
  for (const m of markets) {
    const ids = m.selections.map((s) => s.id);
    const book = bookByOutcome(ids, await openSingles(tx, ids));
    const model = modelMarketOdds(m.event, m, now).odds;
    const shifts = oddShifts(
      book.outcomes.map((o) => ({
        id: o.selectionId,
        oddMilli:
          model[o.selectionId] ?? m.selections.find((s) => s.id === o.selectionId)!.oddMilli,
        handleCents: o.handleCents,
      })),
      rules,
    );
    for (const s of m.selections) {
      const next = shifts[s.id] ?? 0;
      if (next !== s.shiftBps)
        await tx.selection.update({ where: { id: s.id }, data: { shiftBps: next } });
    }
  }
}
