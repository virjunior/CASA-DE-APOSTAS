/** Giro da roleta no banco: valida as fichas, sorteia pelo par de sementes e paga na mesma transação. */
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import type { BetGuard } from "@/server/betting/place";
import { MAX_STAKE_CENTS, MIN_STAKE_CENTS } from "@/server/domain/betting/slip";
import {
  betKey,
  MAX_ROULETTE_CHIPS,
  pocketColor,
  roulettePayoutCents,
  validBet,
  type PocketColor,
  type RouletteChip,
} from "@/server/domain/casino/roulette";
import { spinPocket } from "@/server/domain/casino/draws";
import { playInstant, type RoundResult } from "./casino";

export type RouletteOutcome = { pocket: number; color: PocketColor };

export type SpinResult =
  RoundResult<RouletteOutcome> | { ok: false; code: "INVALID"; message: string };

/** Junta fichas no mesmo lugar e confere a mesa; null se algo está fora da regra. */
export function normalizeChips(chips: readonly RouletteChip[]): RouletteChip[] | string {
  if (!chips.length) return "Ponha pelo menos uma ficha na mesa.";
  const byKey = new Map<string, RouletteChip>();
  for (const c of chips) {
    if (!validBet(c.bet)) return "Aposta fora da mesa.";
    if (!Number.isSafeInteger(c.stakeCents) || c.stakeCents < MIN_STAKE_CENTS)
      return "Cada ficha vale pelo menos 1 crédito.";
    const k = betKey(c.bet);
    const cur = byKey.get(k);
    byKey.set(k, { bet: c.bet, stakeCents: (cur?.stakeCents ?? 0) + c.stakeCents });
  }
  const out = [...byKey.values()];
  if (out.length > MAX_ROULETTE_CHIPS) return `No máximo ${MAX_ROULETTE_CHIPS} apostas por giro.`;
  if (out.reduce((a, c) => a + c.stakeCents, 0) > MAX_STAKE_CENTS)
    return "O total do giro passa do máximo de 10.000 créditos.";
  return out;
}

export async function spinRoulette(
  db: PrismaClient,
  userId: string,
  input: { requestId: string; chips: RouletteChip[] },
  now: Date,
  guard?: BetGuard,
): Promise<SpinResult> {
  const chips = normalizeChips(input.chips);
  if (typeof chips === "string") return { ok: false, code: "INVALID", message: chips };
  const stakeCents = chips.reduce((a, c) => a + c.stakeCents, 0);
  return playInstant(
    db,
    userId,
    { game: "ROULETTE", requestId: input.requestId, stakeCents, bet: chips },
    (s) => {
      const pocket = spinPocket(s.serverSeed, s.clientSeed, s.nonce);
      return {
        payoutCents: roulettePayoutCents(chips, pocket),
        outcome: { pocket, color: pocketColor(pocket) },
      };
    },
    now,
    guard,
  );
}
