// Integração: limites, autoexclusão e notificações contra o Postgres do .env.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { NO_LIMITS } from "@/server/domain/responsible/limits";

const hasDb = Boolean(process.env.DATABASE_URL);
const HOUR = 3_600_000;

describe.skipIf(!hasDb)("jogo responsável (banco)", () => {
  let prisma: PrismaClient;
  let place: typeof import("@/server/betting/place");
  let r: typeof import("./responsible");
  let selectionId: string;
  const users: string[] = [];

  async function newUser(tag: string) {
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: `Teste ${tag}`, email: `resp-${tag}-${Date.now()}@teste.invalid` },
    });
    users.push(u.id);
    await openWallet(prisma, u.id);
    return u.id;
  }

  const bet = (userId: string, stakeCents: number, now: Date) =>
    place.placeBets(
      prisma,
      userId,
      {
        requestId: randomUUID(),
        policy: "any",
        selections: [{ selectionId, oddMilli: 1000 }],
        mode: "single",
        stakes: { [selectionId]: stakeCents },
      },
      now,
      r.responsibleGuard(),
    );

  const balance = async (userId: string) =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    place = await import("@/server/betting/place");
    r = await import("./responsible");
    const sel = await prisma.selection.findFirstOrThrow({
      where: {
        code: "HOME",
        result: "PENDING",
        market: {
          type: "MATCH_RESULT",
          status: "OPEN",
          event: { status: "SCHEDULED", startsAt: { gt: new Date(Date.now() + 2 * 24 * HOUR) } },
        },
      },
      orderBy: { market: { event: { startsAt: "desc" } } },
    });
    selectionId = sel.id;
  });

  afterAll(async () => {
    if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } });
  });

  it("limite de perda bloqueia sem debitar e avisa uma vez só", async () => {
    const userId = await newUser("perda");
    const now = new Date();
    await r.saveLimits(prisma, userId, { ...NO_LIMITS, lossLimitCents: 5_000 }, now);

    expect(await bet(userId, 3_000, now)).toMatchObject({ ok: true });
    const before = await balance(userId);
    const blocked = await bet(userId, 3_000, now);
    expect(blocked).toMatchObject({ ok: false, code: "LIMIT", block: { code: "LOSS_LIMIT" } });
    expect(await balance(userId)).toBe(before);

    if (blocked.ok || blocked.code !== "LIMIT") throw new Error("esperava bloqueio");
    await r.notifyBlock(prisma, userId, blocked.block as never, now);
    await r.notifyBlock(prisma, userId, blocked.block as never, now);
    expect(await prisma.notification.count({ where: { userId, type: "LIMIT_REACHED" } })).toBe(1);
  });

  it("afrouxar espera 24 h; depois vale e avisa", async () => {
    const userId = await newUser("prazo");
    const now = new Date();
    await r.saveLimits(prisma, userId, { ...NO_LIMITS, lossLimitCents: 1_000 }, now);
    const saved = await r.saveLimits(prisma, userId, { ...NO_LIMITS, lossLimitCents: 90_000 }, now);
    expect(saved.pending).toEqual({ lossLimitCents: 90_000 });

    expect(await bet(userId, 2_000, new Date(now.getTime() + HOUR))).toMatchObject({
      code: "LIMIT",
    });
    const later = new Date(now.getTime() + 25 * HOUR);
    const s = await r.getResponsible(prisma, userId, later);
    expect(s.limits.lossLimitCents).toBe(90_000);
    expect(s.pending).toBeNull();
    expect(
      await prisma.notification.count({ where: { userId, title: "Limites atualizados" } }),
    ).toBe(1);
  });

  it("limite de sessão e de créditos adicionados (o bônus de boas-vindas não conta)", async () => {
    const userId = await newUser("sessao");
    const now = new Date();
    await r.saveLimits(
      prisma,
      userId,
      { ...NO_LIMITS, sessionLimitMin: 30, depositLimitCents: 50_000 },
      now,
    );
    // Duas apostas, 31 e 16 min atrás: a sessão de jogo começou há 31 min, mesmo que o login seja novo.
    expect(await bet(userId, 1_000, now)).toMatchObject({ ok: true });
    expect(await bet(userId, 1_000, now)).toMatchObject({ ok: true });
    const placed = await prisma.bet.findMany({ where: { userId }, orderBy: { placedAt: "asc" } });
    await prisma.bet.update({
      where: { id: placed[0]!.id },
      data: { placedAt: new Date(now.getTime() - 31 * 60_000) },
    });
    await prisma.bet.update({
      where: { id: placed[1]!.id },
      data: { placedAt: new Date(now.getTime() - 16 * 60_000) },
    });
    expect(await bet(userId, 1_000, now)).toMatchObject({
      block: { code: "SESSION_LIMIT" },
    });
    // Depois de 30 min sem apostar, a sessão recomeça.
    expect(await bet(userId, 1_000, new Date(now.getTime() + 30 * 60_000))).toMatchObject({
      ok: true,
    });
    expect(await r.depositDemo(prisma, userId, 50_000, now)).toMatchObject({ ok: true });
    expect(await r.depositDemo(prisma, userId, 10_000, now)).toMatchObject({
      ok: false,
      code: "DEPOSIT_LIMIT",
    });
  });

  it("autoexclusão bloqueia aposta e crédito, e não encurta", async () => {
    const userId = await newUser("exclusao");
    const now = new Date();
    const until = await r.selfExclude(prisma, userId, 7, now);
    expect(await r.selfExclude(prisma, userId, 1, now)).toEqual(until);
    expect(await r.excludedUntil(prisma, userId, now)).toEqual(until);
    expect(await bet(userId, 1_000, now)).toMatchObject({ block: { code: "SELF_EXCLUDED" } });
    expect(await r.depositDemo(prisma, userId, 10_000, now)).toMatchObject({
      code: "SELF_EXCLUDED",
    });
    expect(await r.excludedUntil(prisma, userId, new Date(until.getTime() + 1))).toBeNull();
  });
});
