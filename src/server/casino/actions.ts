"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { CLIENT_SEED_RE } from "@/server/domain/casino/fair";
import { MAX_ROULETTE_CHIPS } from "@/server/domain/casino/roulette";
import type { Block } from "@/server/domain/responsible/limits";
import { notifyBlock, responsibleGuard } from "@/server/responsible/responsible";
import { hit, RULES } from "@/server/security/rate-limit";
import { blackjackAction, startBlackjack, type BjResult } from "./blackjack";
import { rotateSeed, type FairState } from "./casino";
import { startCrash, stepCrash, type CrashResult } from "./crash";
import { minesAction, startMines, type MinesResult } from "./mines";
import { spinRoulette, type SpinResult } from "./roulette";
import { dropPlinko, type PlinkoResult } from "./plinko";
import { spinSlot, type SlotResult } from "./slot";

const cents = z.number().int().positive().max(100_000_000);
const third = z.union([z.literal(1), z.literal(2), z.literal(3)]);

const rouletteBet = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("straight"), n: z.number().int().min(0).max(36) }),
  z.object({ kind: z.enum(["red", "black", "even", "odd", "low", "high"]) }),
  z.object({ kind: z.literal("dozen"), n: third }),
  z.object({ kind: z.literal("column"), n: third }),
]);

const spinSchema = z.object({
  requestId: z.string().uuid(),
  chips: z
    .array(z.object({ bet: rouletteBet, stakeCents: cents }))
    .min(1)
    .max(MAX_ROULETTE_CHIPS),
});

export type SpinActionResult = SpinResult | { ok: false; code: "AUTH" | "RATE" };

export async function spinRouletteAction(raw: unknown): Promise<SpinActionResult> {
  const parsed = spinSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Aposta inválida." };
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  if (!(await hit(prisma, `casino:${session.user.id}`, RULES.casino)))
    return { ok: false, code: "RATE" };
  const now = new Date();
  const result = await spinRoulette(prisma, session.user.id, parsed.data, now, responsibleGuard());
  // Sem refresh no giro que deu certo: o saldo novo no cabeçalho entregaria o resultado antes da roda parar.
  // A tela atualiza depois de revelar o número.
  if (!result.ok && result.code === "LIMIT") {
    await notifyBlock(prisma, session.user.id, result.block as Block, now);
    refresh();
  }
  return result;
}

const seedSchema = z.object({ clientSeed: z.string().regex(CLIENT_SEED_RE) });

export type RotateSeedResult =
  { ok: true; state: FairState } | { ok: false; code: "AUTH" | "INVALID" | "RATE" | "OPEN_ROUND" };

export async function rotateSeedAction(raw: unknown): Promise<RotateSeedResult> {
  const parsed = seedSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID" };
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  if (!(await hit(prisma, `casino-seed:${session.user.id}`, RULES.casinoSeed)))
    return { ok: false, code: "RATE" };
  return rotateSeed(prisma, session.user.id, parsed.data.clientSeed, new Date());
}

const startSchema = z.object({ requestId: z.string().uuid(), stakeCents: cents });

export type BlackjackActionResult = BjResult | { ok: false; code: "AUTH" | "RATE" };

/** Sessão, rate limit do cassino e aviso de limite de jogo atingido; comum a blackjack, crash e mines. */
async function guarded<R extends { ok: boolean }>(
  run: (userId: string, now: Date) => Promise<R>,
): Promise<R | { ok: false; code: "AUTH" | "RATE" }> {
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  if (!(await hit(prisma, `casino:${session.user.id}`, RULES.casino)))
    return { ok: false, code: "RATE" };
  const now = new Date();
  const result = await run(session.user.id, now);
  // Como na roleta: sem refresh no meio da rodada; a tela atualiza o saldo quando ela acaba.
  if (!result.ok && "block" in result) {
    await notifyBlock(prisma, session.user.id, result.block as Block, now);
    refresh();
  }
  return result;
}

export async function startBlackjackAction(raw: unknown): Promise<BlackjackActionResult> {
  const parsed = startSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Aposta inválida." };
  return guarded((userId, now) =>
    startBlackjack(prisma, userId, parsed.data, now, responsibleGuard()),
  );
}

const moveSchema = z.object({
  roundId: z.string().min(1).max(64),
  action: z.enum(["hit", "stand", "double", "split"]),
  step: z.number().int().min(0).max(100),
});

export async function blackjackMoveAction(raw: unknown): Promise<BlackjackActionResult> {
  const parsed = moveSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Jogada inválida." };
  return guarded((userId, now) =>
    blackjackAction(prisma, userId, parsed.data, now, responsibleGuard()),
  );
}

const crashStartSchema = z.object({
  requestId: z.string().uuid(),
  stakeCents: cents,
  autoX100: z.number().int().nullable(),
});

export type CrashActionResult = CrashResult | { ok: false; code: "AUTH" | "RATE" };

export async function startCrashAction(raw: unknown): Promise<CrashActionResult> {
  const parsed = crashStartSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Aposta inválida." };
  return guarded((userId, now) => startCrash(prisma, userId, parsed.data, now, responsibleGuard()));
}

const roundSchema = z.object({ roundId: z.string().min(1).max(64) });

/** Saque manual. Sem rate limit próprio além do do cassino: é um clique por rodada. */
export async function cashOutCrashAction(raw: unknown): Promise<CrashActionResult> {
  const parsed = roundSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Rodada inválida." };
  // O instante do saque é o da chegada do pedido: lido antes de qualquer consulta.
  const now = new Date();
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  return stepCrash(prisma, session.user.id, { roundId: parsed.data.roundId, cashout: true }, now);
}

export type SlotActionResult = SlotResult | { ok: false; code: "AUTH" | "RATE" };

export async function spinSlotAction(raw: unknown): Promise<SlotActionResult> {
  const parsed = startSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Aposta inválida." };
  return guarded((userId, now) => spinSlot(prisma, userId, parsed.data, now, responsibleGuard()));
}

const plinkoSchema = startSchema.extend({
  rows: z.union([z.literal(8), z.literal(12), z.literal(16)]),
  risk: z.enum(["low", "medium", "high"]),
});

export type PlinkoActionResult = PlinkoResult | { ok: false; code: "AUTH" | "RATE" };

export async function dropPlinkoAction(raw: unknown): Promise<PlinkoActionResult> {
  const parsed = plinkoSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Aposta inválida." };
  return guarded((userId, now) => dropPlinko(prisma, userId, parsed.data, now, responsibleGuard()));
}

const minesStartSchema = z.object({
  requestId: z.string().uuid(),
  stakeCents: cents,
  mineCount: z.number().int().min(1).max(24),
});

export type MinesActionResult = MinesResult | { ok: false; code: "AUTH" | "RATE" };

export async function startMinesAction(raw: unknown): Promise<MinesActionResult> {
  const parsed = minesStartSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Aposta inválida." };
  return guarded((userId, now) => startMines(prisma, userId, parsed.data, now, responsibleGuard()));
}

const minesMoveSchema = z.object({
  roundId: z.string().min(1).max(64),
  move: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("reveal"), cell: z.number().int().min(0).max(24) }),
    z.object({ kind: z.literal("cashout") }),
  ]),
  step: z.number().int().min(0).max(100),
});

export async function minesMoveAction(raw: unknown): Promise<MinesActionResult> {
  const parsed = minesMoveSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Jogada inválida." };
  return guarded((userId, now) => minesAction(prisma, userId, parsed.data, now));
}
