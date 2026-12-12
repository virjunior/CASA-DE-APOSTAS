/**
 * Mines no banco (D37): as minas são sorteadas na abertura e ficam no `outcome` (a tela só as vê no fim). Cada
 * casa aberta e o saque são uma transação com a carteira travada; o prêmio entra quando a rodada acaba.
 */
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { BetGuard, GuardBlock } from "@/server/betting/place";
import { MAX_STAKE_CENTS, MIN_STAKE_CENTS } from "@/server/domain/betting/slip";
import {
  canCashOut,
  canReveal,
  cashOutMines,
  MINES_MAX,
  MINES_MIN,
  minesPayout,
  minesView,
  newMines,
  reveal,
  type MinesState,
  type MinesView,
} from "@/server/domain/casino/mines";
import { placeMines } from "@/server/domain/casino/draws";
import { InsufficientFundsError, lockWallet, postEntry } from "@/server/wallet/wallet";
import { casinoEdgeBps, playInstant } from "./casino";

export type MinesRound = {
  roundId: string;
  nonce: number;
  view: MinesView;
  balanceCents: number;
  serverSeedHash: string;
  clientSeed: string;
};

export type MinesResult =
  | ({ ok: true } & MinesRound)
  | { ok: false; code: "INSUFFICIENT_FUNDS" | "OPEN_ROUND" | "NOT_FOUND" }
  | { ok: false; code: "LIMIT"; block: GuardBlock }
  | { ok: false; code: "INVALID"; message: string };

export async function startMines(
  db: PrismaClient,
  userId: string,
  input: { requestId: string; stakeCents: number; mineCount: number },
  now: Date,
  guard?: BetGuard,
): Promise<MinesResult> {
  const { stakeCents, mineCount } = input;
  if (!Number.isSafeInteger(stakeCents) || stakeCents < MIN_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta mínima é 1 crédito." };
  if (stakeCents > MAX_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta máxima é 10.000 créditos." };
  if (!Number.isInteger(mineCount) || mineCount < MINES_MIN || mineCount > MINES_MAX)
    return { ok: false, code: "INVALID", message: "Escolha de 1 a 24 minas." };
  const edgeBps = await casinoEdgeBps(db);
  const r = await playInstant<{ stakeCents: number; mineCount: number }, MinesState>(
    db,
    userId,
    { game: "MINES", requestId: input.requestId, stakeCents, bet: { stakeCents, mineCount } },
    (seed) => ({
      payoutCents: 0,
      open: true,
      outcome: newMines({
        stakeCents,
        mineCount,
        edgeBps,
        mines: placeMines(seed.serverSeed, seed.clientSeed, seed.nonce, mineCount),
      }),
    }),
    now,
    guard,
  );
  if (!r.ok) return r;
  return {
    ok: true,
    roundId: r.roundId,
    nonce: r.nonce,
    view: minesView(r.outcome),
    balanceCents: r.balanceCents,
    serverSeedHash: r.serverSeedHash,
    clientSeed: r.clientSeed,
  };
}

class Abort extends Error {
  constructor(public readonly result: MinesResult) {
    super(result.ok ? "ok" : result.code);
  }
}

export type MinesMove = { kind: "reveal"; cell: number } | { kind: "cashout" };

/**
 * Abre uma casa ou sai. `step` é o número de ações que a tela já viu: se não bate (clique repetido, outra aba),
 * nada muda e volta o estado atual.
 */
export async function minesAction(
  db: PrismaClient,
  userId: string,
  input: { roundId: string; move: MinesMove; step: number },
  now: Date,
): Promise<MinesResult> {
  try {
    return await db.$transaction(
      async (tx) => {
        const walletId = await lockWallet(tx, userId);
        if (!walletId) throw new Abort({ ok: false, code: "INSUFFICIENT_FUNDS" });
        const round = await tx.casinoRound.findFirst({
          where: { id: input.roundId, userId, game: "MINES" },
          include: { seed: true, user: { select: { wallet: { select: { balanceCents: true } } } } },
        });
        if (!round) throw new Abort({ ok: false, code: "NOT_FOUND" });
        const state = round.outcome as unknown as MinesState;
        const base = {
          roundId: round.id,
          nonce: round.nonce,
          serverSeedHash: round.seed.serverSeedHash,
          clientSeed: round.seed.clientSeed,
        };
        let balanceCents = round.user.wallet?.balanceCents ?? 0;
        if (!round.open || state.steps !== input.step)
          return { ok: true as const, ...base, view: minesView(state), balanceCents };
        const { move } = input;
        const legal = move.kind === "reveal" ? canReveal(state, move.cell) : canCashOut(state);
        if (!legal)
          throw new Abort({
            ok: false,
            code: "INVALID",
            message:
              move.kind === "reveal" ? "Essa casa já foi aberta." : "Abra pelo menos uma casa.",
          });
        const next = move.kind === "reveal" ? reveal(state, move.cell) : cashOutMines(state);
        const done = next.status !== "playing";
        const payoutCents = done ? minesPayout(next) : 0;
        await tx.casinoRound.update({
          where: { id: round.id },
          data: {
            outcome: next as unknown as Prisma.InputJsonValue,
            payoutCents,
            open: !done,
            settledAt: done ? now : null,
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
        return { ok: true as const, ...base, view: minesView(next), balanceCents };
      },
      { maxWait: 15_000, timeout: 15_000 },
    );
  } catch (e) {
    if (e instanceof Abort) return e.result;
    if (e instanceof InsufficientFundsError) return { ok: false, code: "INSUFFICIENT_FUNDS" };
    throw e;
  }
}

/** Rodada aberta do usuário, para retomar depois de recarregar a página. */
export async function openMines(db: PrismaClient, userId: string): Promise<MinesRound | null> {
  const round = await db.casinoRound.findFirst({
    where: { userId, game: "MINES", open: true },
    include: { seed: { select: { serverSeedHash: true, clientSeed: true } } },
  });
  if (!round) return null;
  return {
    roundId: round.id,
    nonce: round.nonce,
    view: minesView(round.outcome as unknown as MinesState),
    balanceCents: 0,
    serverSeedHash: round.seed.serverSeedHash,
    clientSeed: round.seed.clientSeed,
  };
}
