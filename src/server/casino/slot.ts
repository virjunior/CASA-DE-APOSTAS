/** Giro do caça-níquel no banco (D39): sorteia as três paradas pelo par de sementes e paga na mesma transação. */
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import type { BetGuard } from "@/server/betting/place";
import { MAX_STAKE_CENTS, MIN_STAKE_CENTS } from "@/server/domain/betting/slip";
import { slotStops } from "@/server/domain/casino/draws";
import { slotOutcome, slotPayoutCents, type SlotOutcome } from "@/server/domain/casino/slot";
import { playInstant, type RoundResult } from "./casino";

export type SlotResult = RoundResult<SlotOutcome> | { ok: false; code: "INVALID"; message: string };

export async function spinSlot(
  db: PrismaClient,
  userId: string,
  input: { requestId: string; stakeCents: number },
  now: Date,
  guard?: BetGuard,
): Promise<SlotResult> {
  const { stakeCents } = input;
  if (!Number.isSafeInteger(stakeCents) || stakeCents < MIN_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta mínima é 1 crédito." };
  if (stakeCents > MAX_STAKE_CENTS)
    return { ok: false, code: "INVALID", message: "A aposta máxima é 10.000 créditos." };
  return playInstant(
    db,
    userId,
    { game: "SLOT", requestId: input.requestId, stakeCents, bet: { stakeCents } },
    (s) => {
      const outcome = slotOutcome(slotStops(s.serverSeed, s.clientSeed, s.nonce));
      return { payoutCents: slotPayoutCents(stakeCents, outcome.line), outcome };
    },
    now,
    guard,
  );
}
