/**
 * Crash no banco (D37): a rodada nasce aberta com o ponto de queda gravado (escondido da tela) e o relógio do
 * servidor decide o resto. Toda leitura (saque, espera, nova aposta, página) aplica o que o tempo já decidiu: quem
 * fecha a aba no meio do voo perde na queda ou recebe o saque automático, do mesmo jeito.
 */
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { BetGuard, GuardBlock } from "@/server/betting/place";
import { MAX_STAKE_CENTS, MIN_STAKE_CENTS } from "@/server/domain/betting/slip";
import {
  advance,
  cashOut,
  CRASH_MAX_X100,
  CRASH_MIN_TARGET_X100,
  crashPayout,
  crashView,
  newCrash,
  nextEventAtMs,
  type CrashState,
  type CrashView,
} from "@/server/domain/casino/crash";
import { fairCrashPoint } from "@/server/domain/casino/draws";
import { InsufficientFundsError, lockWallet, postEntry } from "@/server/wallet/wallet";
import { casinoEdgeBps, playInstant } from "./casino";

export type CrashRound = {
  roundId: string;
  nonce: number;
  view: CrashView;
  balanceCents: number;
  serverSeedHash: string;
  clientSeed: string;
};

export type CrashResult =
  | ({ ok: true } & CrashRound)
  | { ok: false; code: "INSUFFICIENT_FUNDS" | "OPEN_ROUND" | "NOT_FOUND" }
  | { ok: false; code: "LIMIT"; block: GuardBlock }
  | { ok: false; code: "INVALID"; message: string };

export function validAuto(autoX100: number | null): boolean {
  return (
    autoX100 === null ||
    (Number.isSafeInteger(autoX100) &&
      autoX100 >= CRASH_MIN_TARGET_X100 &&
      autoX100 <= CRASH_MAX_X100)
  );
}

export async function startCrash(
  db: PrismaClient,
  userId: string,
  input: { requestId: string; stakeCents: number; autoX100: number | null },
  now: Date,
  guard?: BetGuard,
): Promise<CrashResult> {
  const { stakeCents, autoX100 } = input;
  if (!Number.isSafeInteger(stakeCents) || stakeCents < MIN_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta mínima é 1 crédito." };
  if (stakeCents > MAX_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta máxima é 10.000 créditos." };
  if (!validAuto(autoX100))
    return { ok: false, code: "INVALID", message: "O saque automático vai de 1,01× a 1.000×." };

  // Rodada anterior que o relógio já encerrou não pode barrar a nova.
  const open = await db.casinoRound.findFirst({
    where: { userId, game: "CRASH", open: true },
    select: { id: true },
  });
  if (open) await stepCrash(db, userId, { roundId: open.id, cashout: false }, now);

  const edgeBps = await casinoEdgeBps(db);
  const nowMs = now.getTime();
  const r = await playInstant<{ stakeCents: number; autoX100: number | null }, CrashState>(
    db,
    userId,
    { game: "CRASH", requestId: input.requestId, stakeCents, bet: { stakeCents, autoX100 } },
    (seed) => {
      const state = newCrash({
        stakeCents,
        autoX100,
        edgeBps,
        nowMs,
        crashX100: fairCrashPoint(seed.serverSeed, seed.clientSeed, seed.nonce, edgeBps),
      });
      return state.status === "flying"
        ? { payoutCents: 0, outcome: state, open: true }
        : { payoutCents: crashPayout(state), outcome: state };
    },
    now,
    guard,
  );
  if (!r.ok) return r;
  return {
    ok: true,
    roundId: r.roundId,
    nonce: r.nonce,
    view: crashView(r.outcome, nowMs),
    balanceCents: r.balanceCents,
    serverSeedHash: r.serverSeedHash,
    clientSeed: r.clientSeed,
  };
}

class Abort extends Error {
  constructor(public readonly result: CrashResult) {
    super(result.ok ? "ok" : result.code);
  }
}

/**
 * Saque (`cashout: true`) ou só leitura: aplica o relógio, grava o fim da rodada se ela acabou e paga o prêmio.
 * Rodada já encerrada volta como está (clique repetido não paga duas vezes).
 */
export async function stepCrash(
  db: PrismaClient,
  userId: string,
  input: { roundId: string; cashout: boolean },
  now: Date,
): Promise<CrashResult> {
  const nowMs = now.getTime();
  try {
    return await db.$transaction(
      async (tx) => {
        const walletId = await lockWallet(tx, userId);
        if (!walletId) throw new Abort({ ok: false, code: "INSUFFICIENT_FUNDS" });
        const round = await tx.casinoRound.findFirst({
          where: { id: input.roundId, userId, game: "CRASH" },
          include: { seed: true, user: { select: { wallet: { select: { balanceCents: true } } } } },
        });
        if (!round) throw new Abort({ ok: false, code: "NOT_FOUND" });
        const state = round.outcome as unknown as CrashState;
        const base = {
          roundId: round.id,
          nonce: round.nonce,
          serverSeedHash: round.seed.serverSeedHash,
          clientSeed: round.seed.clientSeed,
        };
        let balanceCents = round.user.wallet?.balanceCents ?? 0;
        const next = round.open
          ? input.cashout
            ? cashOut(state, nowMs)
            : advance(state, nowMs)
          : state;
        if (round.open && next.status !== "flying") {
          const payoutCents = crashPayout(next);
          await tx.casinoRound.update({
            where: { id: round.id },
            data: {
              outcome: next as unknown as Prisma.InputJsonValue,
              payoutCents,
              open: false,
              settledAt: new Date(next.endedAtMs!),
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
        }
        return { ok: true as const, ...base, view: crashView(next, nowMs), balanceCents };
      },
      { maxWait: 15_000, timeout: 15_000 },
    );
  } catch (e) {
    if (e instanceof Abort) return e.result;
    if (e instanceof InsufficientFundsError) return { ok: false, code: "INSUFFICIENT_FUNDS" };
    throw e;
  }
}

/** Quanto esperar até o próximo evento da rodada (saque automático ou queda), sem passar de `maxMs`. */
export async function crashWaitMs(
  db: PrismaClient,
  userId: string,
  roundId: string,
  now: Date,
  maxMs: number,
): Promise<number> {
  const round = await db.casinoRound.findFirst({
    where: { id: roundId, userId, game: "CRASH", open: true },
    select: { outcome: true },
  });
  if (!round) return 0;
  const at = nextEventAtMs(round.outcome as unknown as CrashState);
  return at === null ? 0 : Math.min(maxMs, Math.max(0, at - now.getTime()));
}

/** Rodada em voo, para retomar depois de recarregar a página (a que já acabou é encerrada aqui). */
export async function openCrash(
  db: PrismaClient,
  userId: string,
  now: Date,
): Promise<CrashRound | null> {
  const round = await db.casinoRound.findFirst({
    where: { userId, game: "CRASH", open: true },
    select: { id: true },
  });
  if (!round) return null;
  const r = await stepCrash(db, userId, { roundId: round.id, cashout: false }, now);
  return r.ok && r.view.status === "flying" ? r : null;
}
