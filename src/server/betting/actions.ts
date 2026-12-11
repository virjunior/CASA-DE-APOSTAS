"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { MAX_LEGS } from "@/server/domain/betting/slip";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { cashOut, type CashOutResult } from "./cashout";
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
  const result = await placeBets(prisma, session.user.id, { ...rest, ...bet });
  if (result.ok) refresh();
  return result;
}

const cashOutSchema = z.object({
  betId: z.string().min(1).max(64),
  fractionBps: z.number().int().min(1).max(10_000),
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
