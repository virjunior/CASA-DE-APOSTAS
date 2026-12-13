/**
 * Depósito por Pix e saque, ambos FICTÍCIOS (fase 19, D46). Toda mudança de saldo passa pelo `postEntry` numa
 * transação; toda decisão do admin grava AuditLog na mesma transação.
 */
import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { checkDeposit } from "@/server/domain/responsible/limits";
import {
  amountInRange,
  PIX_MAX_CENTS,
  PIX_MAX_PENDING,
  PIX_MIN_CENTS,
  PIX_TTL_MS,
  reconcile,
  signWebhook,
  verifyWebhook,
  WITHDRAW_MAX_CENTS,
  WITHDRAW_MAX_PENDING,
  WITHDRAW_MIN_CENTS,
} from "@/server/domain/payments/payments";
import { formatCredits } from "@/lib/format";
import { audit } from "@/server/admin/access";
import { notify } from "@/server/notifications/notifications";
import { getResponsible, MAX_BALANCE_CENTS, notifyBlock } from "@/server/responsible/responsible";
import { InsufficientFundsError, lockWallet, postEntry } from "@/server/wallet/wallet";

const TX = { maxWait: 15_000, timeout: 15_000 };

/**
 * Segredo do webhook: `PIX_WEBHOOK_SECRET` se existir; senão, derivado do `BETTER_AUTH_SECRET` (HMAC com um rótulo
 * fixo), para o deploy não precisar de mais uma variável. Os dois lados (quem assina e quem confere) são este site.
 */
export function webhookSecret(): string {
  const own = process.env.PIX_WEBHOOK_SECRET;
  if (own) return own;
  const base = process.env.BETTER_AUTH_SECRET;
  if (!base) throw new Error("PIX_WEBHOOK_SECRET ou BETTER_AUTH_SECRET precisa existir");
  return createHmac("sha256", base).update("crava-pix-webhook-v1").digest("hex");
}

/** txid de 26 letras e números, como o campo de verdade (até 35). */
const newTxid = () =>
  randomBytes(20).toString("base64url").replace(/[-_]/g, "").slice(0, 26).toUpperCase();

export type ChargeResult =
  | { ok: true; charge: { id: string; txid: string; amountCents: number; expiresAt: Date } }
  | { ok: false; message: string };

export async function createPixCharge(
  db: PrismaClient,
  userId: string,
  amountCents: number,
  now: Date,
): Promise<ChargeResult> {
  if (!amountInRange(amountCents, PIX_MIN_CENTS, PIX_MAX_CENTS))
    return {
      ok: false,
      message: `Valor entre ${formatCredits(PIX_MIN_CENTS)} e ${formatCredits(PIX_MAX_CENTS)}.`,
    };
  let blocked: Parameters<typeof notifyBlock>[2] | null = null;
  const result = await db.$transaction(async (tx): Promise<ChargeResult> => {
    // Trava antes de somar: dois pedidos juntos não passam do limite de créditos adicionados.
    const walletId = await lockWallet(tx, userId);
    if (!walletId) return { ok: false, message: "Carteira não encontrada." };
    const pending = await tx.pixCharge.findMany({
      where: { userId, status: "PENDING", expiresAt: { gt: now } },
      select: { amountCents: true },
    });
    if (pending.length >= PIX_MAX_PENDING)
      return {
        ok: false,
        message: `Você já tem ${PIX_MAX_PENDING} Pix esperando pagamento. Pague ou espere vencer.`,
      };
    const pendingCents = pending.reduce((a, c) => a + c.amountCents, 0);
    const s = await getResponsible(tx, userId, now);
    // Cobrança em aberto já conta para o limite: senão daria para gerar várias e pagar todas.
    const block = checkDeposit({
      limits: s.limits,
      usage: { ...s.usage, depositedCents: s.usage.depositedCents + pendingCents },
      amountCents,
      now,
      selfExcludedUntil: s.selfExcludedUntil,
    });
    if (block) {
      blocked = block;
      return { ok: false, message: block.message };
    }
    const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: walletId } });
    if (wallet.balanceCents + pendingCents + amountCents > MAX_BALANCE_CENTS)
      return {
        ok: false,
        message: `O saldo de demonstração vai até ${formatCredits(MAX_BALANCE_CENTS)} créditos.`,
      };
    const charge = await tx.pixCharge.create({
      data: {
        userId,
        amountCents,
        txid: newTxid(),
        expiresAt: new Date(now.getTime() + PIX_TTL_MS),
      },
      select: { id: true, txid: true, amountCents: true, expiresAt: true },
    });
    return { ok: true, charge };
  }, TX);
  if (blocked) await notifyBlock(db, userId, blocked, now);
  return result;
}

const webhookBody = z.object({
  id: z.string().min(1).max(100),
  type: z.literal("pix.paid"),
  txid: z.string().min(1).max(35),
  amountCents: z.number().int().positive(),
});

export type WebhookResult = {
  status: 200 | 400 | 401 | 404 | 409 | 422;
  body: { ok: boolean; duplicate?: boolean; error?: string };
};

/**
 * Recebe o aviso "Pix pago". Idempotente: o crédito só acontece na troca PENDING → PAID, feita com uma condição no
 * próprio UPDATE (dois avisos juntos: um troca, o outro acha zero linhas). Aviso repetido responde 200 sem creditar,
 * para quem envia parar de tentar.
 */
export async function handlePixWebhook(
  db: PrismaClient,
  rawBody: string,
  signature: string | null,
  timestamp: string | null,
  now: Date,
): Promise<WebhookResult> {
  const v = verifyWebhook(webhookSecret(), signature, timestamp, rawBody, now);
  if (!v.ok) return { status: 401, body: { ok: false, error: v.reason } };
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { ok: false, error: "JSON" } };
  }
  const p = webhookBody.safeParse(json);
  if (!p.success) return { status: 400, body: { ok: false, error: "BODY" } };
  const evt = p.data;

  return db.$transaction(async (tx): Promise<WebhookResult> => {
    const charge = await tx.pixCharge.findUnique({ where: { txid: evt.txid } });
    if (!charge) return { status: 404, body: { ok: false, error: "TXID" } };
    if (charge.status === "PAID") return { status: 200, body: { ok: true, duplicate: true } };
    if (charge.amountCents !== evt.amountCents)
      return { status: 422, body: { ok: false, error: "AMOUNT" } };
    if (charge.status === "EXPIRED" || charge.expiresAt <= now) {
      await tx.pixCharge.updateMany({
        where: { id: charge.id, status: "PENDING" },
        data: { status: "EXPIRED" },
      });
      return { status: 409, body: { ok: false, error: "EXPIRED" } };
    }
    const flipped = await tx.pixCharge.updateMany({
      where: { id: charge.id, status: "PENDING" },
      data: { status: "PAID", paidAt: now, webhookEventId: evt.id },
    });
    if (flipped.count === 0) return { status: 200, body: { ok: true, duplicate: true } };
    const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId: charge.userId } });
    await postEntry(tx, {
      walletId: wallet.id,
      type: "DEPOSIT_PIX",
      amountCents: charge.amountCents,
      refType: "PixCharge",
      refId: charge.id,
    });
    await notify(tx, charge.userId, {
      type: "SYSTEM",
      title: "Pix recebido",
      body: `+ ${formatCredits(charge.amountCents)} créditos fictícios na sua conta.`,
      href: "/carteira",
    });
    return { status: 200, body: { ok: true } };
  }, TX);
}

/**
 * Botão "simular pagamento": monta o aviso que um banco mandaria, assina e entrega ao mesmo `handlePixWebhook` da
 * rota pública. O id do aviso é fixo por cobrança: clicar duas vezes manda o mesmo aviso, e ele não credita de novo.
 */
export async function simulatePixPayment(
  db: PrismaClient,
  userId: string,
  chargeId: string,
  now: Date,
): Promise<WebhookResult> {
  const charge = await db.pixCharge.findFirst({ where: { id: chargeId, userId } });
  if (!charge) return { status: 404, body: { ok: false, error: "TXID" } };
  const body = JSON.stringify({
    id: `evt_${charge.id}`,
    type: "pix.paid",
    txid: charge.txid,
    amountCents: charge.amountCents,
  });
  const ts = Math.floor(now.getTime() / 1000);
  return handlePixWebhook(db, body, signWebhook(webhookSecret(), ts, body), String(ts), now);
}

export type OpResult = { ok: true; message: string } | { ok: false; message: string };

/** Pede o saque: o valor sai do saldo agora e fica reservado até o admin decidir. */
export async function requestWithdrawal(
  db: PrismaClient,
  userId: string,
  amountCents: number,
): Promise<OpResult> {
  if (!amountInRange(amountCents, WITHDRAW_MIN_CENTS, WITHDRAW_MAX_CENTS))
    return {
      ok: false,
      message: `Saque entre ${formatCredits(WITHDRAW_MIN_CENTS)} e ${formatCredits(WITHDRAW_MAX_CENTS)}.`,
    };
  try {
    return await db.$transaction(async (tx): Promise<OpResult> => {
      const walletId = await lockWallet(tx, userId);
      if (!walletId) return { ok: false, message: "Carteira não encontrada." };
      const pending = await tx.withdrawal.count({ where: { userId, status: "PENDING" } });
      if (pending >= WITHDRAW_MAX_PENDING)
        return {
          ok: false,
          message: `Você já tem ${WITHDRAW_MAX_PENDING} saques esperando aprovação.`,
        };
      const w = await tx.withdrawal.create({ data: { userId, amountCents } });
      await postEntry(tx, {
        walletId,
        type: "WITHDRAWAL",
        amountCents: -amountCents,
        refType: "Withdrawal",
        refId: w.id,
      });
      return {
        ok: true,
        message: `Saque de ${formatCredits(amountCents)} pedido. A equipe confere e aprova.`,
      };
    }, TX);
  } catch (e) {
    if (e instanceof InsufficientFundsError) return { ok: false, message: "Saldo insuficiente." };
    throw e;
  }
}

/** Admin aprova ou recusa. Recusado: o valor volta ao saldo. Só sai de PENDING uma vez (condição no UPDATE). */
export async function reviewWithdrawal(
  db: PrismaClient,
  actorId: string,
  withdrawalId: string,
  decision: "APPROVED" | "REJECTED",
  reason: string | null,
  now: Date,
): Promise<OpResult> {
  return db.$transaction(async (tx): Promise<OpResult> => {
    const w = await tx.withdrawal.findUnique({ where: { id: withdrawalId } });
    if (!w) return { ok: false, message: "Saque não encontrado." };
    const flipped = await tx.withdrawal.updateMany({
      where: { id: w.id, status: "PENDING" },
      data: { status: decision, reason, reviewedById: actorId, reviewedAt: now },
    });
    if (flipped.count === 0) return { ok: false, message: "Esse saque já foi decidido." };
    if (decision === "REJECTED") {
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId: w.userId } });
      await postEntry(tx, {
        walletId: wallet.id,
        type: "WITHDRAWAL_REVERSAL",
        amountCents: w.amountCents,
        refType: "Withdrawal",
        refId: w.id,
      });
    }
    await audit(
      tx,
      actorId,
      decision === "APPROVED" ? "withdrawal.approve" : "withdrawal.reject",
      "Withdrawal",
      w.id,
      { status: "PENDING", amountCents: w.amountCents, userId: w.userId },
      { status: decision, reason },
    );
    await notify(tx, w.userId, {
      type: "SYSTEM",
      title: decision === "APPROVED" ? "Saque aprovado" : "Saque recusado",
      body:
        decision === "APPROVED"
          ? `${formatCredits(w.amountCents)} créditos fictícios enviados.`
          : `${formatCredits(w.amountCents)} créditos voltaram ao seu saldo.${reason ? ` Motivo: ${reason}` : ""}`,
      href: "/carteira",
    });
    return {
      ok: true,
      message: decision === "APPROVED" ? "Saque aprovado." : "Saque recusado; valor devolvido.",
    };
  }, TX);
}

/** O que a pessoa vê na carteira: cobranças e saques mais recentes. */
export async function walletActivity(db: PrismaClient, userId: string, take = 10) {
  const [charges, withdrawals] = await Promise.all([
    db.pixCharge.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        txid: true,
        amountCents: true,
        status: true,
        expiresAt: true,
        paidAt: true,
        createdAt: true,
      },
    }),
    db.withdrawal.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        amountCents: true,
        status: true,
        reason: true,
        createdAt: true,
        reviewedAt: true,
      },
    }),
  ]);
  return { charges, withdrawals };
}

/** Fila do admin: saques esperando, mais antigos primeiro. */
export function pendingWithdrawals(db: PrismaClient, take = 50) {
  return db.withdrawal.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take,
    select: {
      id: true,
      amountCents: true,
      createdAt: true,
      user: {
        select: { id: true, name: true, email: true, wallet: { select: { balanceCents: true } } },
      },
    },
  });
}

/** Conciliação dos últimos `days` dias (pelo dia da cobrança/saque), mais lançamentos órfãos no mesmo período. */
export async function reconciliation(db: PrismaClient, now: Date, days = 30) {
  const since = new Date(now.getTime() - days * 86_400_000);
  const [paidCharges, withdrawals] = await Promise.all([
    db.pixCharge.findMany({
      where: { status: "PAID", createdAt: { gte: since } },
      select: { id: true, amountCents: true },
    }),
    db.withdrawal.findMany({
      where: { createdAt: { gte: since } },
      select: { id: true, amountCents: true, status: true },
    }),
  ]);
  const entrySelect = { id: true, refId: true, amountCents: true } as const;
  const [pixEntries, withdrawalEntries] = await Promise.all([
    db.ledgerEntry.findMany({
      where: {
        type: "DEPOSIT_PIX",
        OR: [{ refId: { in: paidCharges.map((c) => c.id) } }, { createdAt: { gte: since } }],
      },
      select: entrySelect,
    }),
    db.ledgerEntry.findMany({
      where: {
        type: { in: ["WITHDRAWAL", "WITHDRAWAL_REVERSAL"] },
        OR: [{ refId: { in: withdrawals.map((w) => w.id) } }, { createdAt: { gte: since } }],
      },
      select: entrySelect,
    }),
  ]);
  // Lançamento de cobrança/saque anterior à janela entra pelo `createdAt` mas o item não: não é órfão de verdade.
  const keep = async (entries: typeof pixEntries, ids: Set<string>, model: "pix" | "w") => {
    const outside = entries.filter((e) => e.refId && !ids.has(e.refId)).map((e) => e.refId!);
    if (!outside.length) return entries;
    const old =
      model === "pix"
        ? await db.pixCharge.findMany({
            where: { id: { in: outside }, createdAt: { lt: since } },
            select: { id: true },
          })
        : await db.withdrawal.findMany({
            where: { id: { in: outside }, createdAt: { lt: since } },
            select: { id: true },
          });
    const oldIds = new Set(old.map((o) => o.id));
    return entries.filter((e) => !e.refId || !oldIds.has(e.refId));
  };
  const lines = reconcile({
    paidCharges,
    pixEntries: await keep(pixEntries, new Set(paidCharges.map((c) => c.id)), "pix"),
    withdrawals,
    withdrawalEntries: await keep(withdrawalEntries, new Set(withdrawals.map((w) => w.id)), "w"),
  });
  return { days, lines };
}
