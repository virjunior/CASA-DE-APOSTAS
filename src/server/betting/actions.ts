"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { MAX_LEGS } from "@/server/domain/betting/slip";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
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
