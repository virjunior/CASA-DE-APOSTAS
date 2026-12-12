// Integração: crash e mines contra o Postgres do .env (rodada aberta, relógio, saque, ledger, margem gravada).
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { msToReach, type CrashState } from "@/server/domain/casino/crash";
import { fairCrashPoint, placeMines } from "@/server/domain/casino/draws";
import { minesPayoutCents, type MinesState } from "@/server/domain/casino/mines";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("crash e mines (banco)", () => {
  let prisma: PrismaClient;
  let crash: typeof import("./crash");
  let mines: typeof import("./mines");
  const users: string[] = [];

  async function newUser(tag: string) {
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: `Teste ${tag}`, email: `cm-${tag}-${Date.now()}@teste.invalid` },
    });
    users.push(u.id);
    await openWallet(prisma, u.id);
    return u.id;
  }

  const balance = async (userId: string) =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;

  /** Grava um estado escolhido na rodada aberta (o sorteio é testado à parte). */
  async function rig<T>(roundId: string, patch: (s: T) => T) {
    const r = await prisma.casinoRound.findUniqueOrThrow({ where: { id: roundId } });
    await prisma.casinoRound.update({
      where: { id: roundId },
      data: { outcome: patch(r.outcome as unknown as T) as unknown as Prisma.InputJsonValue },
    });
  }

  /** Abre rodadas de crash até sair uma que não cai em 1,00×. */
  async function flying(userId: string, t0: Date, autoX100: number | null = null) {
    for (let i = 0; i < 20; i++) {
      const r = await crash.startCrash(
        prisma,
        userId,
        { requestId: randomUUID(), stakeCents: 1_000, autoX100 },
        t0,
      );
      if (!r.ok) throw new Error(r.code);
      if (r.view.status === "flying") return r;
    }
    throw new Error("nenhuma rodada em voo em 20");
  }

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    crash = await import("./crash");
    mines = await import("./mines");
  });

  afterAll(async () => {
    if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } });
  });

  it("crash: aposta debita, saque paga o multiplicador do instante uma vez só, queda gravada confere", async () => {
    const userId = await newUser("crash");
    const t0 = new Date();
    const before = await balance(userId);
    const r = await flying(userId, t0);
    expect(r.view.crashX100).toBeNull(); // escondido em voo
    await rig<CrashState>(r.roundId, (s) => ({ ...s, crashX100: 500 }));

    const again = await crash.startCrash(
      prisma,
      userId,
      { requestId: randomUUID(), stakeCents: 1_000, autoX100: null },
      new Date(t0.getTime() + 10),
    );
    expect(again).toMatchObject({ ok: false, code: "OPEN_ROUND" });

    const at = new Date(t0.getTime() + msToReach(200));
    const out = await crash.stepCrash(prisma, userId, { roundId: r.roundId, cashout: true }, at);
    if (!out.ok) throw new Error(out.code);
    expect(out.view).toMatchObject({ status: "cashed", cashX100: 200, payoutCents: 2_000 });
    expect(out.view.crashX100).toBe(500);
    const twice = await crash.stepCrash(prisma, userId, { roundId: r.roundId, cashout: true }, at);
    expect(twice.ok && twice.view.payoutCents).toBe(2_000);

    const rounds = await prisma.casinoRound.findMany({ where: { userId } });
    const net = rounds.reduce((a, x) => a + x.payoutCents - x.stakeCents, 0);
    expect(await balance(userId)).toBe(before + net);
    const done = rounds.find((x) => x.id === r.roundId)!;
    expect(done.open).toBe(false);
    expect(done.settledAt?.getTime()).toBe(at.getTime());

    // As outras rodadas (sem mexer) caíram onde o sorteio manda.
    const seed = await prisma.casinoSeed.findFirstOrThrow({ where: { userId, active: true } });
    for (const x of rounds.filter((x) => x.id !== r.roundId))
      expect((x.outcome as unknown as CrashState).crashX100).toBe(
        fairCrashPoint(seed.serverSeed, seed.clientSeed, x.nonce, 100),
      );
  });

  it("crash: rodada esquecida cai sozinha na próxima aposta; saque automático paga pelo relógio", async () => {
    const userId = await newUser("crash-auto");
    const t0 = new Date();
    const lost = await flying(userId, t0);
    await rig<CrashState>(lost.roundId, (s) => ({ ...s, crashX100: 300 }));
    const t1 = new Date(t0.getTime() + 60_000);
    const auto = await flying(userId, t1, 150);
    const old = await prisma.casinoRound.findUniqueOrThrow({ where: { id: lost.roundId } });
    expect(old).toMatchObject({ open: false, payoutCents: 0 });
    expect(old.settledAt?.getTime()).toBe(t0.getTime() + msToReach(300));

    await rig<CrashState>(auto.roundId, (s) => ({ ...s, crashX100: 400 }));
    expect(await crash.crashWaitMs(prisma, userId, auto.roundId, t1, 20_000)).toBe(msToReach(150));
    const r = await crash.stepCrash(
      prisma,
      userId,
      { roundId: auto.roundId, cashout: false },
      new Date(t1.getTime() + 30_000),
    );
    expect(r.ok && r.view).toMatchObject({ status: "cashed", cashX100: 150, payoutCents: 1_500 });
  });

  it("mines: casa livre segue, saque paga, clique repetido não conta; mina zera; margem do Setting vai na rodada", async () => {
    const userId = await newUser("mines");
    const prev = await prisma.setting.findUnique({ where: { key: "casinoEdgeBps" } });
    await prisma.setting.upsert({
      where: { key: "casinoEdgeBps" },
      create: { key: "casinoEdgeBps", value: 200 },
      update: { value: 200 },
    });
    try {
      const before = await balance(userId);
      const r = await mines.startMines(
        prisma,
        userId,
        { requestId: randomUUID(), stakeCents: 1_000, mineCount: 3 },
        new Date(),
      );
      if (!r.ok) throw new Error(r.code);
      expect(r.view.mines).toBeNull();
      expect(r.view.edgeBps).toBe(200);
      expect(await balance(userId)).toBe(before - 1_000);

      const seed = await prisma.casinoSeed.findFirstOrThrow({ where: { userId, active: true } });
      const stored = await prisma.casinoRound.findUniqueOrThrow({ where: { id: r.roundId } });
      expect((stored.outcome as unknown as MinesState).mines).toEqual(
        placeMines(seed.serverSeed, seed.clientSeed, stored.nonce, 3),
      );

      await rig<MinesState>(r.roundId, (s) => ({ ...s, mines: [0, 1, 2] }));
      const move = (step: number, m: import("./mines").MinesMove) =>
        mines.minesAction(prisma, userId, { roundId: r.roundId, move: m, step }, new Date());
      const a = await move(0, { kind: "reveal", cell: 10 });
      expect(a.ok && a.view.revealed).toEqual([10]);
      const repeat = await move(0, { kind: "reveal", cell: 11 });
      expect(repeat.ok && repeat.view.revealed).toEqual([10]);
      await move(1, { kind: "reveal", cell: 11 });
      const out = await move(2, { kind: "cashout" });
      const pay = minesPayoutCents(1_000, 3, 2, 200);
      expect(out.ok && out.view).toMatchObject({ status: "cashed", payoutCents: pay });
      expect(out.ok && out.view.mines).toEqual([0, 1, 2]);
      expect(await balance(userId)).toBe(before - 1_000 + pay);

      const b = await mines.startMines(
        prisma,
        userId,
        { requestId: randomUUID(), stakeCents: 1_000, mineCount: 3 },
        new Date(),
      );
      if (!b.ok) throw new Error(b.code);
      await rig<MinesState>(b.roundId, (s) => ({ ...s, mines: [0, 1, 2] }));
      const boom = await mines.minesAction(
        prisma,
        userId,
        { roundId: b.roundId, move: { kind: "reveal", cell: 2 }, step: 0 },
        new Date(),
      );
      expect(boom.ok && boom.view).toMatchObject({ status: "boom", hit: 2, payoutCents: 0 });
      expect(await balance(userId)).toBe(before - 2_000 + pay);
    } finally {
      if (prev)
        await prisma.setting.update({
          where: { key: "casinoEdgeBps" },
          data: { value: prev.value as Prisma.InputJsonValue },
        });
      else await prisma.setting.delete({ where: { key: "casinoEdgeBps" } });
    }
  });
});
