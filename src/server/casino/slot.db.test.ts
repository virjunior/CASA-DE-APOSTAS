// Integração: giro do caça-níquel (D39) contra o Postgres do .env.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { slotStops } from "@/server/domain/casino/draws";
import { slotOutcome, slotPayoutCents } from "@/server/domain/casino/slot";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("caça-níquel (banco)", () => {
  let prisma: PrismaClient;
  let slot: typeof import("./slot");
  const users: string[] = [];

  async function newUser(tag: string) {
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: `Teste ${tag}`, email: `slot-${tag}-${Date.now()}@teste.invalid` },
    });
    users.push(u.id);
    await openWallet(prisma, u.id);
    return u.id;
  }

  const balance = async (userId: string) =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    slot = await import("./slot");
  });

  afterAll(async () => {
    if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } });
  });

  it("gira pelo par de sementes, paga pela tabela e não repete o mesmo pedido", async () => {
    const userId = await newUser("giro");
    const before = await balance(userId);
    const requestId = randomUUID();
    let balanceNow = before;
    for (let i = 0; i < 20; i++) {
      const res = await slot.spinSlot(
        prisma,
        userId,
        { requestId: i ? randomUUID() : requestId, stakeCents: 500 },
        new Date(),
      );
      if (!res.ok) throw new Error(res.code);
      const seed = await prisma.casinoSeed.findFirstOrThrow({ where: { userId, active: true } });
      const expected = slotOutcome(slotStops(seed.serverSeed, seed.clientSeed, res.nonce));
      expect(res.nonce).toBe(i);
      expect(res.outcome).toEqual(expected);
      expect(res.payoutCents).toBe(slotPayoutCents(500, expected.line));
      balanceNow = balanceNow - 500 + res.payoutCents;
      expect(res.balanceCents).toBe(balanceNow);
    }
    expect(await balance(userId)).toBe(balanceNow);

    const again = await slot.spinSlot(prisma, userId, { requestId, stakeCents: 500 }, new Date());
    expect(again.ok && again.nonce).toBe(0);
    expect(await prisma.casinoRound.count({ where: { userId, game: "SLOT" } })).toBe(20);
  });

  it("recusa aposta fora da faixa e saldo que não cobre", async () => {
    const userId = await newUser("faixa");
    const spin = (stakeCents: number) =>
      slot.spinSlot(prisma, userId, { requestId: randomUUID(), stakeCents }, new Date());
    expect(await spin(50)).toMatchObject({ ok: false, code: "INVALID" });
    expect(await spin(1_000_001)).toMatchObject({ ok: false, code: "INVALID" });
    await prisma.wallet.update({ where: { userId }, data: { balanceCents: 100 } });
    expect(await spin(500)).toMatchObject({ ok: false, code: "INSUFFICIENT_FUNDS" });
  });
});
