// Integração (fase 18): limite por mercado, perfil e odd que se move. Roda contra o Postgres do .env com o seed.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("risco ativo (banco)", () => {
  let prisma: PrismaClient;
  let place: typeof import("@/server/betting/place");
  const users: string[] = [];
  let marketId = "";
  let sel: Record<string, { id: string; oddMilli: number }> = {};

  const newUser = async (tag: string) => {
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: `Teste Risco ${tag}`, email: `risco-${tag}-${randomUUID()}@teste.invalid` },
    });
    users.push(u.id);
    await openWallet(prisma, u.id);
    return u.id;
  };

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    place = await import("@/server/betting/place");
    // Um 1X2 futuro sem aposta aberta, longe dos que os outros testes usam.
    const m = await prisma.market.findFirstOrThrow({
      where: {
        type: "MATCH_RESULT",
        status: "OPEN",
        event: { startsAt: { gt: new Date(Date.now() + 6 * 3_600_000) } },
        selections: { every: { legs: { none: {} } } },
      },
      include: { selections: true },
      orderBy: { event: { startsAt: "desc" } },
    });
    marketId = m.id;
    sel = Object.fromEntries(m.selections.map((s) => [s.code, { id: s.id, oddMilli: s.oddMilli }]));
  });

  afterAll(async () => {
    for (const id of users) await prisma.user.delete({ where: { id } });
    // O deslocamento fica gravado na seleção: volta ao zero para não mexer nos outros testes.
    if (marketId) await prisma.selection.updateMany({ where: { marketId }, data: { shiftBps: 0 } });
  });

  const single = (selectionId: string, oddMilli: number, stakeCents: number) => ({
    requestId: randomUUID(),
    policy: "any" as const,
    selections: [{ selectionId, oddMilli }],
    mode: "single" as const,
    stakes: { [selectionId]: stakeCents },
  });

  it("dinheiro num lado move as odds: o lado cai, os outros sobem", async () => {
    const u = await newUser("move");
    const r = await place.placeBets(prisma, u, single(sel.HOME!.id, sel.HOME!.oddMilli, 30_000));
    expect(r.ok).toBe(true);
    const after = await prisma.selection.findMany({ where: { marketId } });
    const by = Object.fromEntries(after.map((s) => [s.code, s.shiftBps]));
    expect(by.HOME).toBeLessThan(0);
    expect(by.DRAW).toBeGreaterThan(0);
    expect(by.AWAY).toBeGreaterThan(0);

    // A odd que o próximo apostador vê já é a nova (toda leitura passa por currentMarketOdds).
    const { currentMarketOdds } = await import("@/server/live/live");
    const full = await prisma.market.findUniqueOrThrow({
      where: { id: marketId },
      include: {
        selections: true,
        event: {
          include: {
            competition: { include: { sport: true } },
            participants: { include: { participant: true } },
          },
        },
      },
    });
    const cur = currentMarketOdds(full.event, full, new Date());
    expect(cur.odds[sel.HOME!.id]).toBeLessThan(sel.HOME!.oddMilli);

    // Quem viu a odd velha com "não aceitar mudança" é avisado.
    const again = await place.placeBets(prisma, u, {
      ...single(sel.HOME!.id, sel.HOME!.oddMilli, 1000),
      policy: "none",
    });
    expect(again).toMatchObject({ ok: false, code: "ODDS_CHANGED" });
  });

  it("limite por mercado: 500 créditos somados, e diz quanto ainda cabe", async () => {
    const u = await newUser("limite");
    const odd = async (code: string) => {
      const s = await prisma.selection.findUniqueOrThrow({ where: { id: sel[code]!.id } });
      return s.oddMilli;
    };
    expect(
      (await place.placeBets(prisma, u, single(sel.AWAY!.id, await odd("AWAY"), 30_000))).ok,
    ).toBe(true);
    const r = await place.placeBets(prisma, u, single(sel.DRAW!.id, await odd("DRAW"), 25_000));
    expect(r).toMatchObject({ ok: false, code: "RISK" });
    if (!r.ok && r.code === "RISK") expect(r.message).toContain("200,00");
    // Dentro do que cabe, passa.
    expect(
      (await place.placeBets(prisma, u, single(sel.DRAW!.id, await odd("DRAW"), 20_000))).ok,
    ).toBe(true);
  });

  it("perfil: quem ganha muito tem o limite cortado", async () => {
    const u = await newUser("sharp");
    // 10 apostas liquidadas com lucro de 50% sobre o apostado.
    for (let i = 0; i < 10; i++) {
      await prisma.bet.create({
        data: {
          userId: u,
          kind: "SINGLE",
          stakeCents: 1000,
          potentialReturnCents: 1500,
          returnCents: 1500,
          status: "WON",
          settledAt: new Date(),
        },
      });
    }
    const { profileFor, riskRules } = await import("./risk");
    const p = await profileFor(prisma, u, await riskRules(prisma), new Date());
    expect(p.tier).toBe("SHARP");
    // Limite de 1/5: 100 créditos no mercado.
    const s = await prisma.selection.findUniqueOrThrow({ where: { id: sel.AWAY!.id } });
    const r = await place.placeBets(prisma, u, single(s.id, s.oddMilli, 15_000));
    expect(r).toMatchObject({ ok: false, code: "RISK" });
    expect((await place.placeBets(prisma, u, single(s.id, s.oddMilli, 10_000))).ok).toBe(true);
  });
});
