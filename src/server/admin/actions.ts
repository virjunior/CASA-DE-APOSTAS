"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/server/db/prisma";
import { getAdmin } from "./access";
import { DEMO_ADMIN_MESSAGE } from "@/lib/demo";
import { hit, RULES } from "@/server/security/rate-limit";
import {
  adjustCredits,
  cancelEvent,
  MARGIN_RANGE_BPS,
  setEventMarkets,
  setCasinoEdge,
  setHouseMargin,
  type OpResult,
} from "./operations";
import { CASINO_EDGE_RANGE_BPS } from "@/server/casino/casino";

const DENIED: OpResult = { ok: false, message: "Sem permissão." };
const INVALID: OpResult = { ok: false, message: "Dados inválidos." };
const id = z.string().min(1).max(64);
const reason = z.string().trim().min(3).max(200);

/** Toda action do admin confere o papel no banco de novo: a tela escondida não é a barreira. */
async function run(fn: (actorId: string) => Promise<OpResult>): Promise<OpResult> {
  const admin = await getAdmin();
  if (!admin) return DENIED;
  if (admin.demo) return { ok: false, message: DEMO_ADMIN_MESSAGE };
  if (!(await hit(prisma, `admin:${admin.id}`, RULES.admin)))
    return { ok: false, message: "Muitos pedidos seguidos. Espere um minuto." };
  const r = await fn(admin.id);
  if (r.ok) refresh();
  return r;
}

export async function setEventMarketsAction(raw: unknown): Promise<OpResult> {
  const p = z.object({ eventId: id, status: z.enum(["SUSPENDED", "OPEN"]) }).safeParse(raw);
  if (!p.success) return INVALID;
  return run((actor) => setEventMarkets(prisma, actor, p.data.eventId, p.data.status));
}

export async function cancelEventAction(raw: unknown): Promise<OpResult> {
  const p = z.object({ eventId: id, reason }).safeParse(raw);
  if (!p.success) return { ok: false, message: "Escreva o motivo (pelo menos 3 letras)." };
  return run((actor) => cancelEvent(prisma, actor, p.data.eventId, p.data.reason, new Date()));
}

export async function adjustCreditsAction(raw: unknown): Promise<OpResult> {
  const p = z
    .object({
      userId: id,
      amountCents: z
        .number()
        .int()
        .refine((n) => n !== 0 && Math.abs(n) <= 10_000_000),
      reason,
    })
    .safeParse(raw);
  if (!p.success) return { ok: false, message: "Valor diferente de zero (até 100.000) e motivo." };
  return run((actor) =>
    adjustCredits(prisma, actor, p.data.userId, p.data.amountCents, p.data.reason),
  );
}

export async function setHouseMarginAction(raw: unknown): Promise<OpResult> {
  const p = z
    .object({ bps: z.number().int().min(MARGIN_RANGE_BPS.min).max(MARGIN_RANGE_BPS.max) })
    .safeParse(raw);
  if (!p.success) return { ok: false, message: "Margem entre 2% e 15%." };
  return run((actor) => setHouseMargin(prisma, actor, p.data.bps));
}

export async function setCasinoEdgeAction(raw: unknown): Promise<OpResult> {
  const p = z
    .object({
      bps: z.number().int().min(CASINO_EDGE_RANGE_BPS.min).max(CASINO_EDGE_RANGE_BPS.max),
    })
    .safeParse(raw);
  if (!p.success) return { ok: false, message: "Margem do cassino entre 0% e 5%." };
  return run((actor) => setCasinoEdge(prisma, actor, p.data.bps));
}
