// Integração (fase 19): Pix fictício com webhook assinado e idempotente; saque em fila com auditoria.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { signWebhook } from "@/server/domain/payments/payments";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Pix e saque fictícios (banco)", () => {
  let prisma: PrismaClient;
  let pay: typeof import("@/server/payments/payments");
  const users: string[] = [];

  const newUser = async (tag: string) => {
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: `Teste Pix ${tag}`, email: `pix-${tag}-${randomUUID()}@teste.invalid` },
    });
    users.push(u.id);
    await openWallet(prisma, u.id);
    return u.id;
  };
  const balance = async (userId: string) =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;
  const pixCredits = (userId: string) =>
    prisma.ledgerEntry.count({ where: { wallet: { userId }, type: "DEPOSIT_PIX" } });

  /** O aviso que um banco mandaria, assinado com o segredo do site. */
  const signed = (evt: object, now: Date, secret = pay.webhookSecret()) => {
    const body = JSON.stringify(evt);
    const ts = Math.floor(now.getTime() / 1000);
    return [body, signWebhook(secret, ts, body), String(ts)] as const;
  };

  beforeAll(async () => {
    process.env.BETTER_AUTH_SECRET ||= "segredo-so-do-teste";
    prisma = (await import("@/server/db/prisma")).prisma;
    pay = await import("@/server/payments/payments");
  });

  afterAll(async () => {
    for (const id of users) await prisma.user.delete({ where: { id } });
  });

  it("webhook repetido não credita duas vezes (em sequência e ao mesmo tempo)", async () => {
    const u = await newUser("dup");
    const now = new Date();
    const c = await pay.createPixCharge(prisma, u, 10_000, now);
    expect(c.ok).toBe(true);
    if (!c.ok) return;
    const evt = {
      id: `evt_${randomUUID()}`,
      type: "pix.paid",
      txid: c.charge.txid,
      amountCents: 10_000,
    };
    const [body, sig, ts] = signed(evt, now);

    const first = await pay.handlePixWebhook(prisma, body, sig, ts, now);
    expect(first).toEqual({ status: 200, body: { ok: true } });
    const again = await pay.handlePixWebhook(prisma, body, sig, ts, now);
    expect(again).toEqual({ status: 200, body: { ok: true, duplicate: true } });
    // Outro aviso (id diferente) para a mesma cobrança também não credita.
    const [b2, s2, t2] = signed({ ...evt, id: `evt_${randomUUID()}` }, now);
    expect((await pay.handlePixWebhook(prisma, b2, s2, t2, now)).body.duplicate).toBe(true);

    expect(await balance(u)).toBe(110_000);
    expect(await pixCredits(u)).toBe(1);

    // Dois avisos chegando juntos para outra cobrança: um credita, o outro vê que já foi.
    const c2 = await pay.createPixCharge(prisma, u, 5_000, now);
    if (!c2.ok) throw new Error(c2.message);
    const [b3, s3, t3] = signed(
      { ...evt, id: `evt_${randomUUID()}`, txid: c2.charge.txid, amountCents: 5_000 },
      now,
    );
    const both = await Promise.all([
      pay.handlePixWebhook(prisma, b3, s3, t3, now),
      pay.handlePixWebhook(prisma, b3, s3, t3, now),
    ]);
    expect(both.map((r) => r.body.duplicate ?? false).sort()).toEqual([false, true]);
    expect(await balance(u)).toBe(115_000);
    expect(await pixCredits(u)).toBe(2);
  });

  it("assinatura errada, valor diferente e cobrança vencida não creditam", async () => {
    const u = await newUser("ruim");
    const now = new Date();
    const c = await pay.createPixCharge(prisma, u, 10_000, now);
    if (!c.ok) throw new Error(c.message);
    const evt = {
      id: `evt_${randomUUID()}`,
      type: "pix.paid",
      txid: c.charge.txid,
      amountCents: 10_000,
    };

    const [body, , ts] = signed(evt, now);
    const forged = signed(evt, now, "segredo-de-outro")[1];
    expect((await pay.handlePixWebhook(prisma, body, forged, ts, now)).status).toBe(401);

    const [b2, s2, t2] = signed({ ...evt, amountCents: 99_999 }, now);
    expect((await pay.handlePixWebhook(prisma, b2, s2, t2, now)).status).toBe(422);

    const later = new Date(now.getTime() + 31 * 60_000);
    const [b3, s3, t3] = signed(evt, later);
    expect((await pay.handlePixWebhook(prisma, b3, s3, t3, later)).status).toBe(409);
    expect((await prisma.pixCharge.findUniqueOrThrow({ where: { id: c.charge.id } })).status).toBe(
      "EXPIRED",
    );

    expect(await balance(u)).toBe(100_000);
    expect(await pixCredits(u)).toBe(0);
  });

  it("botão de simular usa o mesmo caminho e é idempotente", async () => {
    const u = await newUser("sim");
    const now = new Date();
    const c = await pay.createPixCharge(prisma, u, 5_000, now);
    if (!c.ok) throw new Error(c.message);
    expect((await pay.simulatePixPayment(prisma, u, c.charge.id, now)).body).toEqual({ ok: true });
    expect((await pay.simulatePixPayment(prisma, u, c.charge.id, now)).body.duplicate).toBe(true);
    // Cobrança de outra pessoa: não acha.
    const other = await newUser("outro");
    expect((await pay.simulatePixPayment(prisma, other, c.charge.id, now)).status).toBe(404);
    expect(await balance(u)).toBe(105_000);
  });

  it("limite de créditos adicionados conta o Pix e as cobranças em aberto", async () => {
    const u = await newUser("limite");
    const now = new Date();
    await prisma.responsibleSettings.create({
      data: { userId: u, periodDays: 1, depositLimitCents: 15_000 },
    });
    expect((await pay.createPixCharge(prisma, u, 10_000, now)).ok).toBe(true);
    const over = await pay.createPixCharge(prisma, u, 10_000, now);
    expect(over.ok).toBe(false);
  });

  it("saque: sai do saldo no pedido; recusado volta; decidido uma vez só; tudo auditado", async () => {
    const u = await newUser("saque");
    const admin = await newUser("admin");
    const now = new Date();
    expect((await pay.requestWithdrawal(prisma, u, 30_000)).ok).toBe(true);
    expect(await balance(u)).toBe(70_000);
    expect((await pay.requestWithdrawal(prisma, u, 80_000)).ok).toBe(false);

    const [w] = await prisma.withdrawal.findMany({ where: { userId: u } });
    const rej = await pay.reviewWithdrawal(
      prisma,
      admin,
      w!.id,
      "REJECTED",
      "dados não batem",
      now,
    );
    expect(rej.ok).toBe(true);
    expect(await balance(u)).toBe(100_000);
    const twice = await pay.reviewWithdrawal(prisma, admin, w!.id, "APPROVED", null, now);
    expect(twice.ok).toBe(false);
    expect(await balance(u)).toBe(100_000);

    expect((await pay.requestWithdrawal(prisma, u, 20_000)).ok).toBe(true);
    const w2 = await prisma.withdrawal.findFirstOrThrow({
      where: { userId: u, status: "PENDING" },
    });
    expect((await pay.reviewWithdrawal(prisma, admin, w2.id, "APPROVED", null, now)).ok).toBe(true);
    expect(await balance(u)).toBe(80_000);

    const logs = await prisma.auditLog.findMany({
      where: { entity: "Withdrawal", entityId: { in: [w!.id, w2.id] } },
      select: { action: true },
    });
    expect(logs.map((l) => l.action).sort()).toEqual(["withdrawal.approve", "withdrawal.reject"]);
  });

  it("conciliação: o que foi feito aqui bate com o extrato", async () => {
    const r = await pay.reconciliation(prisma, new Date());
    for (const line of r.lines) {
      expect(line.diffCents).toBe(0);
      expect(line.unmatched).toEqual([]);
    }
  });
});
