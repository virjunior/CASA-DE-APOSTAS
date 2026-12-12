/** Bola do plinko no banco (D41): sorteia o caminho pelo par de sementes e paga na mesma transação. */
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import type { BetGuard } from "@/server/betting/place";
import { MAX_STAKE_CENTS, MIN_STAKE_CENTS } from "@/server/domain/betting/slip";
import { plinkoPath } from "@/server/domain/casino/draws";
import {
  plinkoOutcome,
  plinkoPayoutCents,
  validPlinko,
  type PlinkoOutcome,
  type PlinkoRisk,
} from "@/server/domain/casino/plinko";
import { playInstant, type RoundResult } from "./casino";

export type PlinkoResult =
  RoundResult<PlinkoOutcome> | { ok: false; code: "INVALID"; message: string };

export async function dropPlinko(
  db: PrismaClient,
  userId: string,
  input: { requestId: string; stakeCents: number; rows: number; risk: string },
  now: Date,
  guard?: BetGuard,
): Promise<PlinkoResult> {
  const { stakeCents, rows } = input;
  if (!validPlinko(rows, input.risk)) return { ok: false, code: "INVALID", message: "Mesa inválida." };
  const risk = input.risk as PlinkoRisk;
  if (!Number.isSafeInteger(stakeCents) || stakeCents < MIN_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta mínima é 1 crédito." };
  if (stakeCents > MAX_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta máxima é 10.000 créditos." };
  return playInstant(
    db,
    userId,
    { game: "PLINKO", requestId: input.requestId, stakeCents, bet: { stakeCents, rows, risk } },
    (s) => {
      const outcome = plinkoOutcome(rows, risk, plinkoPath(s.serverSeed, s.clientSeed, s.nonce, rows));
      return { payoutCents: plinkoPayoutCents(stakeCents, outcome.x100), outcome };
    },
    now,
    guard,
  );
}
