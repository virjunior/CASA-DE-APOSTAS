// Integração: giro da roleta, ledger, sementes e jogo responsável contra o Postgres do .env.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { hashSeed } from "@/server/domain/casino/fair";
import { spinPocket } from "@/server/domain/casino/draws";
import { roulettePayoutCents } from "@/server/domain/casino/roulette";
import { NO_LIMITS } from "@/server/domain/responsible/limits";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("cassino (banco)", () => {
  let prisma: PrismaClient;
  let casino: typeof import("./casino");
  let roulette: typeof import("./roulette");
  let r: typeof import("@/server/responsible/responsible");
  const users: string[] = [];

  async function newUser(tag: string) {
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: `Teste ${tag}`, email: `cas-${tag}-${Date.now()}@teste.invalid` },
    });
    users.push(u.id);
    await openWallet(prisma, u.id);
    return u.id;
  }

  const balance = async (userId: string) =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;

  const red = (stakeCents: number) => [{ bet: { kind: "red" as const }, stakeCents }];

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    casino = await import("./casino");
    roulette = await import("./roulette");
    r = await import("@/server/responsible/responsible");
  });

  afterAll(async () => {
    if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } });
  });

  it("giro debita, paga pelo sorteio e grava no ledger; o mesmo pedido não gira duas vezes", async () => {
    const userId = await newUser("giro");
    const before = await balance(userId);
    const requestId = randomUUID();
    const chips = [{ bet: { kind: "straight" as const, n: 7 }, stakeCents: 100 }, ...red(1_000)];
    const res = await roulette.spinRoulette(prisma, userId, { requestId, chips }, new Date());
    if (!res.ok) throw new Error(res.code);
    expect(res.stakeCents).toBe(1_100);
    expect(res.payoutCents).toBe(roulettePayoutCents(chips, res.outcome.pocket));
    expect(res.balanceCents).toBe(before - 1_100 + res.payoutCents);
    expect(await balance(userId)).toBe(res.balanceCents);

    const entries = await prisma.ledgerEntry.findMany({
      where: { refType: "CasinoRound", refId: res.roundId },
    });
    expect(entries.map((e) => e.type).sort()).toEqual(
      res.payoutCents ? ["PAYOUT", "STAKE"] : ["STAKE"],
    );

    const again = await roulette.spinRoulette(prisma, userId, { requestId, chips }, new Date());
    expect(again).toMatchObject({ ok: true, roundId: res.roundId });
    expect(await prisma.casinoRound.count({ where: { userId } })).toBe(1);
  });

  it("nonce sobe por rodada; trocar a semente revela a antiga e o jogador confere o resultado", async () => {
    const userId = await newUser("semente");
    const first = await casino.getFairState(prisma, userId);
    expect(first.nonce).toBe(0);
    expect(first.previous).toBeNull();

    const spins = [];
    for (let i = 0; i < 3; i++) {
      const s = await roulette.spinRoulette(
        prisma,
        userId,
        { requestId: randomUUID(), chips: red(100) },
        new Date(),
      );
      if (!s.ok) throw new Error(s.code);
      expect(s.nonce).toBe(i);
      expect(s.serverSeedHash).toBe(first.serverSeedHash);
      spins.push(s);
    }

    const rotated = await casino.rotateSeed(prisma, userId, "minha-sorte", new Date());
    if (!rotated.ok) throw new Error(rotated.code);
    const next = rotated.state;
    expect(next.clientSeed).toBe("minha-sorte");
    expect(next.nonce).toBe(0);
    expect(next.serverSeedHash).not.toBe(first.serverSeedHash);
    const prev = next.previous!;
    expect(hashSeed(prev.serverSeed)).toBe(first.serverSeedHash);
    expect(prev.nonce).toBe(3);
    for (const s of spins)
      expect(spinPocket(prev.serverSeed, prev.clientSeed, s.nonce)).toBe(s.outcome.pocket);
  });

  it("saldo insuficiente e aposta fora da mesa não gravam nada", async () => {
    const userId = await newUser("saldo");
    const all = await balance(userId);
    expect(
      await roulette.spinRoulette(
        prisma,
        userId,
        { requestId: randomUUID(), chips: red(all + 100) },
        new Date(),
      ),
    ).toMatchObject({ ok: false });
    expect(
      await roulette.spinRoulette(
        prisma,
        userId,
        { requestId: randomUUID(), chips: [{ bet: { kind: "straight", n: 40 }, stakeCents: 100 }] },
        new Date(),
      ),
    ).toMatchObject({ ok: false, code: "INVALID" });
    expect(await balance(userId)).toBe(all);
    expect(await prisma.casinoRound.count({ where: { userId } })).toBe(0);
  });

  it("autoexclusão e limite de valor apostado bloqueiam o cassino; a rodada conta no limite", async () => {
    const userId = await newUser("limite");
    const now = new Date();
    await r.saveLimits(prisma, userId, { ...NO_LIMITS, stakeLimitCents: 1_500 }, now);
    const spin = (stake: number) =>
      roulette.spinRoulette(
        prisma,
        userId,
        { requestId: randomUUID(), chips: red(stake) },
        now,
        r.responsibleGuard(),
      );
    expect(await spin(1_000)).toMatchObject({ ok: true });
    expect(await spin(1_000)).toMatchObject({
      ok: false,
      code: "LIMIT",
      block: { code: "STAKE_LIMIT" },
    });

    const other = await newUser("exclusao");
    await r.selfExclude(prisma, other, 1, now);
    const before = await balance(other);
    expect(
      await roulette.spinRoulette(
        prisma,
        other,
        { requestId: randomUUID(), chips: red(100) },
        now,
        r.responsibleGuard(),
      ),
    ).toMatchObject({ ok: false, code: "LIMIT", block: { code: "SELF_EXCLUDED" } });
    expect(await balance(other)).toBe(before);
  });

  it("rodada de cassino conta no relógio da sessão de jogo", async () => {
    const userId = await newUser("sessao");
    const now = new Date();
    expect(await r.playSessionStart(prisma, userId, now)).toBeNull();
    const at = new Date(now.getTime() - 10 * 60_000);
    await roulette.spinRoulette(prisma, userId, { requestId: randomUUID(), chips: red(100) }, at);
    expect((await r.playSessionStart(prisma, userId, now))?.getTime()).toBe(at.getTime());
  });
});
