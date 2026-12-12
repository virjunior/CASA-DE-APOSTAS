// Integração: rodada aberta do blackjack, ações, ledger e sementes contra o Postgres do .env.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { BetGuard } from "@/server/betting/place";
import { deal, settle, type BjState } from "@/server/domain/casino/blackjack";
import { fairDraw } from "@/server/domain/casino/draws";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("blackjack (banco)", () => {
  let prisma: PrismaClient;
  let bj: typeof import("./blackjack");
  let casino: typeof import("./casino");
  const users: string[] = [];

  async function newUser(tag: string) {
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: `Teste ${tag}`, email: `bj-${tag}-${Date.now()}@teste.invalid` },
    });
    users.push(u.id);
    await openWallet(prisma, u.id);
    return u.id;
  }

  const balance = async (userId: string) =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;

  /** Dá mãos até sair uma que fica aberta (sem blackjack de nenhum lado). */
  async function openHand(userId: string, stakeCents = 1_000) {
    for (let i = 0; i < 30; i++) {
      const r = await bj.startBlackjack(
        prisma,
        userId,
        { requestId: randomUUID(), stakeCents },
        new Date(),
      );
      if (!r.ok) throw new Error(r.code);
      if (!r.view.done) return r;
    }
    throw new Error("nenhuma mão aberta em 30");
  }

  /** Troca as cartas da rodada aberta por um par de 8 contra um 6 da banca (para testar dobrar e dividir). */
  async function rigPair(roundId: string, stakeCents: number) {
    const state: BjState = {
      hands: [{ cards: [7, 20], stakeCents, doubled: false, done: false }],
      active: 0,
      dealer: [5, 9],
      cursor: 4,
      split: false,
      steps: 0,
      done: false,
    };
    await prisma.casinoRound.update({
      where: { id: roundId },
      data: { outcome: state as unknown as Prisma.InputJsonValue },
    });
  }

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    bj = await import("./blackjack");
    casino = await import("./casino");
  });

  afterAll(async () => {
    if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } });
  });

  it("dar as cartas debita; a mão aberta segura outra e a troca de semente; parar paga pelo acerto", async () => {
    const userId = await newUser("fluxo");
    const before = await balance(userId);
    const r = await openHand(userId);
    const spent = (await prisma.casinoRound.findMany({ where: { userId } })).reduce(
      (a, x) => a + x.stakeCents - x.payoutCents,
      0,
    );
    expect(await balance(userId)).toBe(before - spent);
    expect(r.view.dealer[1]).toBeNull();

    const blocked = await bj.startBlackjack(
      prisma,
      userId,
      { requestId: randomUUID(), stakeCents: 1_000 },
      new Date(),
    );
    expect(blocked).toEqual({ ok: false, code: "OPEN_ROUND" });
    expect(await casino.rotateSeed(prisma, userId, "outra", new Date())).toEqual({
      ok: false,
      code: "OPEN_ROUND",
    });

    const mid = await balance(userId);
    const done = await bj.blackjackAction(
      prisma,
      userId,
      { roundId: r.roundId, action: "stand", step: 0 },
      new Date(),
    );
    if (!done.ok) throw new Error(done.code);
    expect(done.view.done).toBe(true);
    expect(done.view.dealer.every((c) => c !== null)).toBe(true);
    const paid = done.view.payoutCents ?? 0;
    expect(done.balanceCents).toBe(mid + paid);
    expect(await balance(userId)).toBe(mid + paid);

    const round = await prisma.casinoRound.findUniqueOrThrow({ where: { id: r.roundId } });
    expect(round).toMatchObject({ open: false, payoutCents: paid, stakeCents: 1_000 });
    expect(round.settledAt).not.toBeNull();

    // A mesma ação de novo (clique duplo) não mexe em nada.
    const again = await bj.blackjackAction(
      prisma,
      userId,
      { roundId: r.roundId, action: "stand", step: 0 },
      new Date(),
    );
    expect(again).toMatchObject({ ok: true, view: { done: true } });
    expect(await balance(userId)).toBe(mid + paid);

    // Fechada a mão, a semente troca; com a semente revelada, as cartas se refazem.
    const rot = await casino.rotateSeed(prisma, userId, "outra", new Date());
    expect(rot.ok).toBe(true);
    const seed = await prisma.casinoSeed.findUniqueOrThrow({ where: { id: round.seedId } });
    const replay = deal(1_000, fairDraw(seed.serverSeed, seed.clientSeed, round.nonce));
    expect(replay.hands[0]!.cards).toEqual(done.view.hands[0]!.cards);
    expect(replay.dealer.slice(0, 2)).toEqual(done.view.dealer.slice(0, 2));
  });

  it("dividir e dobrar lançam aposta a mais no ledger; o prêmio confere com a regra", async () => {
    const userId = await newUser("dividir");
    const r = await openHand(userId, 500);
    await rigPair(r.roundId, 500);
    const before = await balance(userId);

    const split = await bj.blackjackAction(
      prisma,
      userId,
      { roundId: r.roundId, action: "split", step: 0 },
      new Date(),
    );
    if (!split.ok) throw new Error(split.code);
    expect(split.view.hands).toHaveLength(2);
    expect(split.balanceCents).toBe(before - 500);

    const dbl = await bj.blackjackAction(
      prisma,
      userId,
      { roundId: r.roundId, action: "double", step: 1 },
      new Date(),
    );
    if (!dbl.ok) throw new Error(dbl.code);
    expect(dbl.view.hands[0]!.doubled).toBe(true);

    let cur = dbl;
    while (!cur.view.done) {
      const next = await bj.blackjackAction(
        prisma,
        userId,
        { roundId: r.roundId, action: "stand", step: cur.view.steps },
        new Date(),
      );
      if (!next.ok) throw new Error(next.code);
      cur = next;
    }
    const round = await prisma.casinoRound.findUniqueOrThrow({ where: { id: r.roundId } });
    const state = round.outcome as unknown as BjState;
    expect(round.stakeCents).toBe(1_500);
    expect(round.payoutCents).toBe(settle(state).payoutCents);

    const entries = await prisma.ledgerEntry.findMany({
      where: { refType: "CasinoRound", refId: r.roundId },
      orderBy: { createdAt: "asc" },
    });
    const stakes = entries.filter((e) => e.type === "STAKE").map((e) => e.amountCents);
    expect(stakes.sort()).toEqual([-500, -500, -500]);
    expect(await balance(userId)).toBe(before - 1_000 + round.payoutCents);
  });

  it("dobrar passa pelo jogo responsável e pelo saldo; jogada fora de hora não vale", async () => {
    const userId = await newUser("limite");
    const r = await openHand(userId, 1_000);
    await rigPair(r.roundId, 1_000);
    const block: BetGuard = async () => ({ code: "STAKE_LIMIT", message: "Limite." });
    expect(
      await bj.blackjackAction(
        prisma,
        userId,
        { roundId: r.roundId, action: "double", step: 0 },
        new Date(),
        block,
      ),
    ).toMatchObject({ ok: false, code: "LIMIT", block: { code: "STAKE_LIMIT" } });

    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId } });
    await prisma.wallet.update({ where: { id: wallet.id }, data: { balanceCents: 500 } });
    expect(
      await bj.blackjackAction(
        prisma,
        userId,
        { roundId: r.roundId, action: "double", step: 0 },
        new Date(),
      ),
    ).toEqual({ ok: false, code: "INSUFFICIENT_FUNDS" });

    const round = await prisma.casinoRound.findUniqueOrThrow({ where: { id: r.roundId } });
    expect(round).toMatchObject({ open: true, stakeCents: 1_000 });

    // Outra conta não mexe na mão.
    const other = await newUser("outra");
    expect(
      await bj.blackjackAction(
        prisma,
        other,
        { roundId: r.roundId, action: "stand", step: 0 },
        new Date(),
      ),
    ).toEqual({ ok: false, code: "NOT_FOUND" });
  });
});
