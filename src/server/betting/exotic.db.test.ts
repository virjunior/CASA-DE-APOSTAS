// Integração: exata/trifeta sob demanda, aposta e liquidação pelo páreo simulado.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("exata e trifeta (banco)", () => {
  let prisma: PrismaClient;
  let exotic: typeof import("./exotic");
  let place: typeof import("./place");
  let settle: typeof import("./settle");
  let userId = "";
  let eventId = "";
  let startsAt = new Date();
  let order: number[] = [];

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    exotic = await import("./exotic");
    place = await import("./place");
    settle = await import("./settle");
    const { openWallet } = await import("@/server/wallet/wallet");
    const { finalOutcome } = await import("@/server/domain/events/outcome");
    const { runnerRating } = await import("@/server/domain/odds/markets");
    const u = await prisma.user.create({
      data: { name: "Teste Exata", email: `exata-${Date.now()}@teste.invalid` },
    });
    userId = u.id;
    await openWallet(prisma, userId);
    const ev = await prisma.event.findFirst({
      where: {
        kind: "RACE",
        startsAt: { gt: new Date(Date.now() + 10 * 60_000) },
        markets: { some: { type: "RACE_TRIFECTA" } },
      },
      include: { runners: { include: { horse: true, jockey: true } } },
      orderBy: { startsAt: "desc" },
    });
    if (!ev) {
      // O catálogo do banco de dev anda com o relógio: depois de um dia sem `pnpm db:seed`, não sobra páreo futuro.
      console.warn(
        "exotic.db.test: nenhum páreo futuro no banco; rode `pnpm db:seed` para testar.",
      );
      return;
    }
    eventId = ev.id;
    startsAt = ev.startsAt;
    const o = finalOutcome({
      sportSlug: "turfe",
      simSeed: ev.simSeed,
      runners: ev.runners
        .filter((r) => !r.scratched)
        .map((r) => ({
          number: r.number,
          rating: runnerRating(r.horse.rating, r.jockey?.rating ?? null),
        })),
    });
    if (o.kind !== "RACE") throw new Error("esperava páreo");
    order = o.order;
  });

  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    // A liquidação acima rodou com o relógio adiantado: devolve o páreo ao estado de antes da largada.
    if (eventId) {
      await prisma.event.update({ where: { id: eventId }, data: { status: "SCHEDULED" } });
      await prisma.market.updateMany({ where: { eventId }, data: { status: "OPEN" } });
      await prisma.selection.updateMany({
        where: { market: { eventId } },
        data: { result: "PENDING" },
      });
      await prisma.raceRunner.updateMany({ where: { eventId }, data: { finishPos: null } });
    }
  });

  it("cria a seleção uma vez só e devolve a mesma depois", async (ctx) => {
    if (!eventId) return ctx.skip();
    const a = await exotic.ensureExoticSelection(
      prisma,
      { eventId, type: "RACE_EXACTA", numbers: [order[1]!, order[0]!] },
      new Date(),
    );
    const b = await exotic.ensureExoticSelection(
      prisma,
      { eventId, type: "RACE_EXACTA", numbers: [order[1]!, order[0]!] },
      new Date(),
    );
    expect(a.ok && b.ok && a.selectionId === b.selectionId).toBe(true);
    const closed = await exotic.ensureExoticSelection(
      prisma,
      { eventId, type: "RACE_EXACTA", numbers: [order[0]!, order[1]!] },
      new Date(startsAt.getTime() + 1000),
    );
    expect(closed).toEqual({ ok: false, code: "CLOSED" });
  });

  it("trifeta certa ganha e exata invertida perde na liquidação", async (ctx) => {
    if (!eventId) return ctx.skip();
    const now = new Date();
    const tri = await exotic.ensureExoticSelection(
      prisma,
      { eventId, type: "RACE_TRIFECTA", numbers: order.slice(0, 3) },
      now,
    );
    const ex = await exotic.ensureExoticSelection(
      prisma,
      { eventId, type: "RACE_EXACTA", numbers: [order[1]!, order[0]!] },
      now,
    );
    if (!tri.ok || !ex.ok) throw new Error("sem seleção");
    const r = await place.placeBets(
      prisma,
      userId,
      {
        requestId: randomUUID(),
        policy: "none",
        selections: [
          { selectionId: tri.selectionId, oddMilli: tri.oddMilli },
          { selectionId: ex.selectionId, oddMilli: ex.oddMilli },
        ],
        mode: "single",
        stakes: { [tri.selectionId]: 100, [ex.selectionId]: 100 },
      },
      now,
    );
    expect(r.ok).toBe(true);

    await settle.settleDue(prisma, new Date(startsAt.getTime() + 10 * 60_000), { userId });
    const bets = await prisma.bet.findMany({
      where: { userId },
      include: { legs: { select: { selectionId: true } } },
    });
    const byLeg = (id: string) => bets.find((b) => b.legs[0]!.selectionId === id)!;
    expect(byLeg(tri.selectionId)).toMatchObject({
      status: "WON",
      returnCents: Math.floor((100 * tri.oddMilli) / 1000),
    });
    expect(byLeg(ex.selectionId).status).toBe("LOST");
  });
});
