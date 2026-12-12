// Integração: bola do plinko (D41) contra o Postgres do .env.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { plinkoPath } from "@/server/domain/casino/draws";
import { plinkoOutcome, plinkoPayoutCents } from "@/server/domain/casino/plinko";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("plinko (banco)", () => {
  let prisma: PrismaClient;
  let plinko: typeof import("./plinko");
  const users: string[] = [];

  async function newUser(tag: string) {
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: `Teste ${tag}`, email: `plinko-${tag}-${Date.now()}@teste.invalid` },
    });
    users.push(u.id);
    await openWallet(prisma, u.id);
    return u.id;
  }

  const balance = async (userId: string) =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    plinko = await import("./plinko");
  });

  afterAll(async () => {
    if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } });
  });

  it("cai pelo par de sementes, paga pela tabela e não repete o mesmo pedido", async () => {
    const userId = await newUser("bola");
    const before = await balance(userId);
    const requestId = randomUUID();
    const tables = [
      [8, "low"],
      [12, "medium"],
      [16, "high"],
    ] as const;
    let balanceNow = before;
    for (let i = 0; i < 18; i++) {
      const [rows, risk] = tables[i % 3]!;
      const res = await plinko.dropPlinko(
        prisma,
        userId,
        { requestId: i ? randomUUID() : requestId, stakeCents: 500, rows, risk },
        new Date(),
      );
      if (!res.ok) throw new Error(res.code);
      const seed = await prisma.casinoSeed.findFirstOrThrow({ where: { userId, active: true } });
      const expected = plinkoOutcome(
        rows,
        risk,
        plinkoPath(seed.serverSeed, seed.clientSeed, res.nonce, rows),
      );
      expect(res.nonce).toBe(i);
      expect(res.outcome).toEqual(expected);
      expect(res.payoutCents).toBe(plinkoPayoutCents(500, expected.x100));
      balanceNow = balanceNow - 500 + res.payoutCents;
      expect(res.balanceCents).toBe(balanceNow);
    }
    expect(await balance(userId)).toBe(balanceNow);

    const again = await plinko.dropPlinko(
      prisma,
      userId,
      { requestId, stakeCents: 500, rows: 8, risk: "low" },
      new Date(),
    );
    expect(again.ok && again.nonce).toBe(0);
    expect(await prisma.casinoRound.count({ where: { userId, game: "PLINKO" } })).toBe(18);
  });

  it("recusa mesa inexistente, aposta fora da faixa e saldo que não cobre", async () => {
    const userId = await newUser("faixa");
    const drop = (stakeCents: number, rows = 8, risk = "low") =>
      plinko.dropPlinko(
        prisma,
        userId,
        { requestId: randomUUID(), stakeCents, rows, risk },
        new Date(),
      );
    expect(await drop(500, 10)).toMatchObject({ ok: false, code: "INVALID" });
    expect(await drop(500, 8, "extreme")).toMatchObject({ ok: false, code: "INVALID" });
    expect(await drop(50)).toMatchObject({ ok: false, code: "INVALID" });
    expect(await drop(1_000_001)).toMatchObject({ ok: false, code: "INVALID" });
    await prisma.wallet.update({ where: { userId }, data: { balanceCents: 100 } });
    expect(await drop(500)).toMatchObject({ ok: false, code: "INSUFFICIENT_FUNDS" });
  });
});
