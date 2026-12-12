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
import { spinRoulette, type SpinResult } from "./roulette";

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

async function guarded(
  run: (userId: string, now: Date) => Promise<BjResult>,
): Promise<BlackjackActionResult> {
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  if (!(await hit(prisma, `casino:${session.user.id}`, RULES.casino)))
    return { ok: false, code: "RATE" };
  const now = new Date();
  const result = await run(session.user.id, now);
  // Como na roleta: sem refresh no meio da mão; a tela atualiza o saldo quando a rodada acaba.
  if (!result.ok && result.code === "LIMIT") {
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
