"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { MAX_LEGS } from "@/server/domain/betting/slip";
import { CASHOUT_FRACTIONS_BPS } from "@/server/domain/betting/cashout";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { cashOut, type CashOutResult } from "./cashout";
import { ensureExoticSelection, type ExoticResult } from "./exotic";
import type { Block } from "@/server/domain/responsible/limits";
import { notifyBlock, responsibleGuard } from "@/server/responsible/responsible";
import { placeBets, type PlaceResult } from "./place";

const cents = z.number().int().positive().max(100_000_000);
const odd = z.number().int().min(1000).max(10_000_000);

const schema = z.object({
  requestId: z.string().uuid(),
  policy: z.enum(["none", "higher", "any"]),
  selections: z
    .array(z.object({ selectionId: z.string().min(1).max(64), oddMilli: odd }))
    .min(1)
    .max(MAX_LEGS),
  bet: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("single"), stakes: z.record(z.string().max(64), cents) }),
    z.object({ mode: z.literal("multiple"), stakeCents: cents }),
    z.object({
      mode: z.literal("system"),
      k: z.number().int().min(2).max(7),
      stakePerLineCents: cents,
    }),
    z.object({ mode: z.literal("builder"), stakeCents: cents, oddMilli: odd }),
  ]),
});

export type PlaceBetInput = z.input<typeof schema>;
export type PlaceBetResult = PlaceResult | { ok: false; code: "AUTH" | "INVALID" };

export async function placeBetAction(raw: unknown): Promise<PlaceBetResult> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID" };
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  const { bet, ...rest } = parsed.data;
  const now = new Date();
  const result = await placeBets(
    prisma,
    session.user.id,
    { ...rest, ...bet },
    now,
    responsibleGuard(session.session.createdAt),
  );
  if (result.ok) refresh();
  else if (result.code === "LIMIT") {
    await notifyBlock(prisma, session.user.id, result.block as Block, now);
    refresh();
  }
  return result;
}

const cashOutSchema = z.object({
  betId: z.string().min(1).max(64),
  // Só as frações da tela: uma fração livre (1 bp) chegava a pagar sem encerrar nada.
  fractionBps: z
    .number()
    .int()
    .refine((f) => (CASHOUT_FRACTIONS_BPS as readonly number[]).includes(f)),
  seenValueCents: cents,
});

export type CashOutActionResult = CashOutResult | { ok: false; code: "AUTH" | "INVALID" };

export async function cashOutAction(raw: unknown): Promise<CashOutActionResult> {
  const parsed = cashOutSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID" };
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  const result = await cashOut(prisma, session.user.id, parsed.data);
  if (result.ok) refresh();
  return result;
}

const exoticSchema = z.object({
  eventId: z.string().min(1).max(64),
  type: z.enum(["RACE_EXACTA", "RACE_TRIFECTA"]),
  numbers: z.array(z.number().int().min(1).max(40)).min(2).max(3),
});

/** Monta a seleção de exata/trifeta (cria se for a primeira vez). Não precisa de conta: só cota. */
export async function exoticSelectionAction(raw: unknown): Promise<ExoticResult> {
  const parsed = exoticSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID" };
  return ensureExoticSelection(prisma, parsed.data, new Date());
}
