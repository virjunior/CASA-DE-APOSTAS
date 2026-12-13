"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { getAdmin } from "@/server/admin/access";
import { DEMO_ADMIN_MESSAGE } from "@/lib/demo";
import { pixCopyPaste } from "@/server/domain/payments/payments";
import { hit, RULES } from "@/server/security/rate-limit";
import {
  createPixCharge,
  requestWithdrawal,
  reviewWithdrawal,
  simulatePixPayment,
  type OpResult,
} from "./payments";

const cents = z.number().int().positive().max(100_000_000);
const AUTH = { ok: false, message: "Entre na sua conta." } as const;
const RATE = { ok: false, message: "Muitos pedidos seguidos. Espere um minuto." } as const;

async function user() {
  const session = await getSession();
  if (!session) return null;
  if (!(await hit(prisma, `wallet:${session.user.id}`, RULES.wallet))) return "RATE" as const;
  return session.user.id;
}

export type PixChargeView = {
  id: string;
  txid: string;
  amountCents: number;
  expiresAt: string;
  copyPaste: string;
};

export async function createPixAction(
  raw: unknown,
): Promise<{ ok: true; charge: PixChargeView } | { ok: false; message: string }> {
  const p = z.object({ amountCents: cents }).safeParse(raw);
  if (!p.success) return { ok: false, message: "Valor inválido." };
  const u = await user();
  if (!u) return AUTH;
  if (u === "RATE") return RATE;
  const r = await createPixCharge(prisma, u, p.data.amountCents, new Date());
  if (!r.ok) return r;
  refresh();
  return {
    ok: true,
    charge: {
      ...r.charge,
      expiresAt: r.charge.expiresAt.toISOString(),
      copyPaste: pixCopyPaste(r.charge.txid, r.charge.amountCents),
    },
  };
}

const PAY_MESSAGE: Record<string, string> = {
  EXPIRED: "Este Pix venceu. Gere outro.",
  TXID: "Cobrança não encontrada.",
  AMOUNT: "O valor do aviso não bate com a cobrança.",
};

export async function simulatePixAction(raw: unknown): Promise<OpResult> {
  const p = z.object({ chargeId: z.string().min(1).max(64) }).safeParse(raw);
  if (!p.success) return { ok: false, message: "Pedido inválido." };
  const u = await user();
  if (!u) return AUTH;
  if (u === "RATE") return RATE;
  const r = await simulatePixPayment(prisma, u, p.data.chargeId, new Date());
  refresh();
  if (r.body.ok)
    return {
      ok: true,
      message: r.body.duplicate ? "Esse Pix já tinha sido pago." : "Pix recebido.",
    };
  return { ok: false, message: PAY_MESSAGE[r.body.error ?? ""] ?? "Não deu para confirmar." };
}

export async function requestWithdrawalAction(raw: unknown): Promise<OpResult> {
  const p = z.object({ amountCents: cents }).safeParse(raw);
  if (!p.success) return { ok: false, message: "Valor inválido." };
  const u = await user();
  if (!u) return AUTH;
  if (u === "RATE") return RATE;
  const r = await requestWithdrawal(prisma, u, p.data.amountCents);
  if (r.ok) refresh();
  return r;
}

export async function reviewWithdrawalAction(raw: unknown): Promise<OpResult> {
  const p = z
    .object({
      withdrawalId: z.string().min(1).max(64),
      decision: z.enum(["APPROVED", "REJECTED"]),
      reason: z.string().trim().max(200).optional(),
    })
    .safeParse(raw);
  if (!p.success) return { ok: false, message: "Dados inválidos." };
  if (p.data.decision === "REJECTED" && (p.data.reason?.length ?? 0) < 3)
    return { ok: false, message: "Escreva o motivo da recusa (pelo menos 3 letras)." };
  const admin = await getAdmin();
  if (!admin) return { ok: false, message: "Sem permissão." };
  if (admin.demo) return { ok: false, message: DEMO_ADMIN_MESSAGE };
  if (!(await hit(prisma, `admin:${admin.id}`, RULES.admin))) return RATE;
  const r = await reviewWithdrawal(
    prisma,
    admin.id,
    p.data.withdrawalId,
    p.data.decision,
    p.data.reason || null,
    new Date(),
  );
  if (r.ok) refresh();
  return r;
}
