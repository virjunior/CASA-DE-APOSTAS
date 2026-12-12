// Teste de integração: roda contra o Postgres do .env (`pnpm db:up`). Sem DATABASE_URL, é pulado.
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("carteira (banco)", () => {
  let prisma: PrismaClient;
  let w: typeof import("./wallet");
  let userId: string;

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    w = await import("./wallet");
    const user = await prisma.user.create({
      data: { name: "Teste Carteira", email: `carteira-${Date.now()}@teste.invalid` },
    });
    userId = user.id;
  });

  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
  });

  const ledgerSum = async (walletId: string) =>
    (await prisma.ledgerEntry.aggregate({ where: { walletId }, _sum: { amountCents: true } }))._sum
      .amountCents ?? 0;

  it("abre com 1.000 créditos e um lançamento, e abrir de novo não duplica", async () => {
    const [a, b] = await Promise.all([w.openWallet(prisma, userId), w.openWallet(prisma, userId)]);
    expect(a.id).toBe(b.id);
    expect(a.balanceCents).toBe(w.WELCOME_BONUS_CENTS);
    const again = await w.openWallet(prisma, userId);
    expect(again.balanceCents).toBe(w.WELCOME_BONUS_CENTS);
    const entries = await prisma.ledgerEntry.findMany({ where: { walletId: a.id } });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      type: "DEPOSIT_DEMO",
      amountCents: 100_000,
      balanceAfterCents: 100_000,
    });
  });

  it("debita, recusa saque maior que o saldo e não deixa rastro da recusa", async () => {
    const wallet = await w.openWallet(prisma, userId);
    const entry = await prisma.$transaction((tx) =>
      w.postEntry(tx, {
        walletId: wallet.id,
        type: "STAKE",
        amountCents: -30_000,
        refType: "Bet",
        refId: "x",
      }),
    );
    expect(entry.balanceAfterCents).toBe(70_000);

    await expect(
      prisma.$transaction((tx) =>
        w.postEntry(tx, { walletId: wallet.id, type: "STAKE", amountCents: -70_001 }),
      ),
    ).rejects.toBeInstanceOf(w.InsufficientFundsError);

    expect(await w.getBalanceCents(prisma, userId)).toBe(70_000);
    expect(await prisma.ledgerEntry.count({ where: { walletId: wallet.id } })).toBe(2);
  });

  it("valor zero ou fracionado é recusado", async () => {
    const wallet = await w.openWallet(prisma, userId);
    for (const amountCents of [0, 1.5, Number.NaN]) {
      await expect(
        prisma.$transaction((tx) =>
          w.postEntry(tx, { walletId: wallet.id, type: "ADJUST", amountCents }),
        ),
      ).rejects.toBeInstanceOf(RangeError);
    }
  });

  it("saídas simultâneas nunca deixam o saldo negativo, e o ledger fecha com o saldo", async () => {
    const wallet = await w.openWallet(prisma, userId); // 700,00 neste ponto
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () =>
        // Folga de espera: 8 transações disputando a mesma carteira esperam a trava da linha uma da outra, e juntas
        // chegaram a estourar o maxWait padrão (2 s) com a suíte inteira rodando em paralelo.
        prisma.$transaction(
          (tx) => w.postEntry(tx, { walletId: wallet.id, type: "STAKE", amountCents: -15_000 }),
          { maxWait: 15_000, timeout: 15_000 },
        ),
      ),
    );
    const ok = results.filter((r) => r.status === "fulfilled").length;
    expect(ok).toBe(4); // 4 × 150,00 = 600,00 ≤ 700,00 < 5 × 150,00
    for (const r of results) {
      if (r.status === "rejected") expect(r.reason).toBeInstanceOf(w.InsufficientFundsError);
    }
    const balance = await w.getBalanceCents(prisma, userId);
    expect(balance).toBe(10_000);
    expect(await ledgerSum(wallet.id)).toBe(balance);
  });
});
