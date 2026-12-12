"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { EXCLUSION_DAYS, PERIOD_DAYS, type Limits } from "@/server/domain/responsible/limits";
import { markAllRead } from "@/server/notifications/notifications";
import {
  DEPOSIT_OPTIONS_CENTS,
  depositDemo,
  saveLimits,
  selfExclude,
  type DepositResult,
} from "./responsible";
import { hit, RULES } from "@/server/security/rate-limit";
import { isDemoEmail } from "@/lib/demo";

const amount = z.number().int().positive().max(100_000_000).nullable();

const limitsSchema = z.object({
  periodDays: z.union(
    PERIOD_DAYS.map((d) => z.literal(d)) as [z.ZodLiteral<1>, z.ZodLiteral<7>, z.ZodLiteral<30>],
  ),
  depositLimitCents: amount,
  lossLimitCents: amount,
  stakeLimitCents: amount,
  sessionLimitMin: z
    .number()
    .int()
    .min(5)
    .max(24 * 60)
    .nullable(),
});

export type SaveLimitsActionResult =
  | { ok: true; pending: Partial<Limits> | null; pendingFrom: string | null }
  | { ok: false; code: "AUTH" | "INVALID" | "RATE" | "DEMO" };

export async function saveLimitsAction(raw: unknown): Promise<SaveLimitsActionResult> {
  const parsed = limitsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID" };
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  // Conta demo (D38): limites travados, senão um visitante tranca a conta para os outros.
  if (isDemoEmail(session.user.email)) return { ok: false, code: "DEMO" };
  if (!(await hit(prisma, `limits:${session.user.id}`, RULES.limits)))
    return { ok: false, code: "RATE" };
  const r = await saveLimits(prisma, session.user.id, parsed.data, new Date());
  refresh();
  return { ok: true, pending: r.pending, pendingFrom: r.pendingFrom?.toISOString() ?? null };
}

const excludeSchema = z.object({
  days: z.union(
    EXCLUSION_DAYS.map((d) => z.literal(d)) as [z.ZodLiteral<number>, ...z.ZodLiteral<number>[]],
  ),
  confirm: z.literal(true),
});

export async function selfExcludeAction(
  raw: unknown,
): Promise<{ ok: true; until: string } | { ok: false; code: "AUTH" | "INVALID" | "DEMO" }> {
  const parsed = excludeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID" };
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH" };
  if (isDemoEmail(session.user.email)) return { ok: false, code: "DEMO" };
  const until = await selfExclude(prisma, session.user.id, parsed.data.days, new Date());
  refresh();
  return { ok: true, until: until.toISOString() };
}

const depositSchema = z.object({
  amountCents: z.union(
    DEPOSIT_OPTIONS_CENTS.map((d) => z.literal(d)) as [
      z.ZodLiteral<number>,
      ...z.ZodLiteral<number>[],
    ],
  ),
});

export async function depositDemoAction(
  raw: unknown,
): Promise<DepositResult | { ok: false; code: "AUTH" | "INVALID" | "RATE"; message: string }> {
  const parsed = depositSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "INVALID", message: "Valor inválido." };
  const session = await getSession();
  if (!session) return { ok: false, code: "AUTH", message: "Entre na sua conta." };
  if (!(await hit(prisma, `wallet:${session.user.id}`, RULES.wallet)))
    return { ok: false, code: "RATE", message: "Muitos pedidos seguidos. Espere um minuto." };
  const r = await depositDemo(prisma, session.user.id, parsed.data.amountCents, new Date());
  refresh();
  return r;
}

/** Ação de formulário: funciona antes da hidratação (o clique não se perde em página lenta). */
export async function markAllReadAction(): Promise<void> {
  const session = await getSession();
  if (!session) return;
  await markAllRead(prisma, session.user.id, new Date());
  refresh();
}
