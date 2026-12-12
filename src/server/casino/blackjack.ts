/**
 * Blackjack no banco: a rodada nasce aberta (estado em `outcome`), cada ação é uma transação com a carteira
 * travada, e o prêmio entra quando a última mão acaba. Dobrar e dividir lançam um `STAKE` a mais e passam pelo
 * jogo responsável como uma aposta nova.
 */
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { BetGuard, GuardBlock } from "@/server/betting/place";
import { MAX_STAKE_CENTS, MIN_STAKE_CENTS } from "@/server/domain/betting/slip";
import {
  act,
  deal,
  extraStake,
  legalActions,
  settle,
  totalStake,
  viewOf,
  type BjAction,
  type BjState,
  type BjView,
} from "@/server/domain/casino/blackjack";
import { fairDraw } from "@/server/domain/casino/draws";
import { InsufficientFundsError, lockWallet, postEntry } from "@/server/wallet/wallet";
import { playInstant } from "./casino";

export type BjRound = {
  roundId: string;
  nonce: number;
  view: BjView;
  balanceCents: number;
  serverSeedHash: string;
  clientSeed: string;
};

export type BjResult =
  | ({ ok: true } & BjRound)
  | { ok: false; code: "INSUFFICIENT_FUNDS" | "OPEN_ROUND" | "NOT_FOUND" }
  | { ok: false; code: "LIMIT"; block: GuardBlock }
  | { ok: false; code: "INVALID"; message: string };

export async function startBlackjack(
  db: PrismaClient,
  userId: string,
  input: { requestId: string; stakeCents: number },
  now: Date,
  guard?: BetGuard,
): Promise<BjResult> {
  const { stakeCents } = input;
  if (!Number.isSafeInteger(stakeCents) || stakeCents < MIN_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta mínima é 1 crédito." };
  if (stakeCents > MAX_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta máxima é 10.000 créditos." };
  const r = await playInstant<{ stakeCents: number }, BjState>(
    db,
    userId,
    { game: "BLACKJACK", requestId: input.requestId, stakeCents, bet: { stakeCents } },
    (seed) => {
      const state = deal(stakeCents, fairDraw(seed.serverSeed, seed.clientSeed, seed.nonce));
      return state.done
        ? { payoutCents: settle(state).payoutCents, outcome: state }
        : { payoutCents: 0, outcome: state, open: true };
    },
    now,
    guard,
  );
  if (!r.ok) return r;
  return {
    ok: true,
    roundId: r.roundId,
    nonce: r.nonce,
    view: viewOf(r.outcome),
    balanceCents: r.balanceCents,
    serverSeedHash: r.serverSeedHash,
    clientSeed: r.clientSeed,
  };
}

class Abort extends Error {
  constructor(public readonly result: BjResult) {
    super(result.ok ? "ok" : result.code);
  }
}

/**
 * Uma ação do jogador. `step` é o número de ações que a tela já viu: se não bate (clique repetido, outra aba),
 * nada muda e volta o estado atual.
 */
export async function blackjackAction(
  db: PrismaClient,
  userId: string,
  input: { roundId: string; action: BjAction; step: number },
  now: Date,
  guard?: BetGuard,
): Promise<BjResult> {
  try {
    return await db.$transaction(
      async (tx) => {
        const walletId = await lockWallet(tx, userId);
        if (!walletId) throw new Abort({ ok: false, code: "INSUFFICIENT_FUNDS" });
        const round = await tx.casinoRound.findFirst({
          where: { id: input.roundId, userId, game: "BLACKJACK" },
          include: { seed: true, user: { select: { wallet: { select: { balanceCents: true } } } } },
        });
        if (!round) throw new Abort({ ok: false, code: "NOT_FOUND" });
        const state = round.outcome as unknown as BjState;
        const base = {
          roundId: round.id,
          nonce: round.nonce,
          serverSeedHash: round.seed.serverSeedHash,
          clientSeed: round.seed.clientSeed,
        };
        const balance = round.user.wallet?.balanceCents ?? 0;
        if (!round.open || state.steps !== input.step)
          return { ok: true as const, ...base, view: viewOf(state), balanceCents: balance };
        if (!legalActions(state).includes(input.action))
          throw new Abort({ ok: false, code: "INVALID", message: "Essa jogada não vale agora." });

        const extra = extraStake(state, input.action);
        let balanceCents = balance;
        if (extra > 0) {
          const block = guard ? await guard(tx, userId, extra, now) : null;
          if (block) throw new Abort({ ok: false, code: "LIMIT", block });
          const entry = await postEntry(tx, {
            walletId,
            type: "STAKE",
            amountCents: -extra,
            refType: "CasinoRound",
            refId: round.id,
          });
          balanceCents = entry.balanceAfterCents;
        }

        const next = act(
          state,
          input.action,
          fairDraw(round.seed.serverSeed, round.seed.clientSeed, round.nonce),
        );
        const payoutCents = next.done ? settle(next).payoutCents : 0;
        await tx.casinoRound.update({
          where: { id: round.id },
          data: {
            outcome: next as unknown as Prisma.InputJsonValue,
            stakeCents: totalStake(next),
            payoutCents,
            open: !next.done,
            settledAt: next.done ? now : null,
          },
        });
        if (payoutCents > 0) {
          const entry = await postEntry(tx, {
            walletId,
            type: "PAYOUT",
            amountCents: payoutCents,
            refType: "CasinoRound",
            refId: round.id,
          });
          balanceCents = entry.balanceAfterCents;
        }
        return { ok: true as const, ...base, view: viewOf(next), balanceCents };
      },
      { maxWait: 15_000, timeout: 15_000 },
    );
  } catch (e) {
    if (e instanceof Abort) return e.result;
    if (e instanceof InsufficientFundsError) return { ok: false, code: "INSUFFICIENT_FUNDS" };
    throw e;
  }
}

/** Rodada aberta do usuário, para retomar a mão depois de recarregar a página. */
export async function openBlackjack(db: PrismaClient, userId: string): Promise<BjRound | null> {
  const round = await db.casinoRound.findFirst({
    where: { userId, game: "BLACKJACK", open: true },
    include: { seed: { select: { serverSeedHash: true, clientSeed: true } } },
  });
  if (!round) return null;
  return {
    roundId: round.id,
    nonce: round.nonce,
    view: viewOf(round.outcome as unknown as BjState),
    balanceCents: 0,
    serverSeedHash: round.seed.serverSeedHash,
    clientSeed: round.seed.clientSeed,
  };
}
