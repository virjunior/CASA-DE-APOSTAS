// Integração: roda contra o Postgres do .env, com os mercados da fase 9 (`pnpm db:markets` ou seed novo).
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("criar aposta (banco)", () => {
  let prisma: PrismaClient;
  let place: typeof import("./place");
  let builder: typeof import("./builder");
  let userId: string;
  let ids: string[] = [];
  let otherEvent: string | null = null;

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    place = await import("./place");
    builder = await import("./builder");
    const { openWallet } = await import("@/server/wallet/wallet");
    const user = await prisma.user.create({
      data: { name: "Teste Builder", email: `builder-${Date.now()}@teste.invalid` },
    });
    userId = user.id;
    await openWallet(prisma, userId);
    // Jogo de futebol futuro que já tem os mercados novos.
    const ev = await prisma.event.findFirstOrThrow({
      where: {
        startsAt: { gt: new Date(Date.now() + 3_600_000) },
        markets: { some: { type: "PLAYER_TO_SCORE" } },
      },
      include: { markets: { include: { selections: true } } },
      orderBy: { startsAt: "asc" },
    });
    const sel = (type: string, code?: string) =>
      ev.markets.find((m) => m.type === type)!.selections.find((s) => !code || s.code === code)!.id;
    ids = [sel("MATCH_RESULT", "HOME"), sel("BTTS", "YES"), sel("PLAYER_TO_SCORE")];
    const other = await prisma.selection.findFirst({
      where: {
        code: "HOME",
        market: {
          type: "MATCH_RESULT",
          event: { id: { not: ev.id }, startsAt: { gt: new Date() } },
        },
      },
    });
    otherEvent = other?.id ?? null;
  });

  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
  });

  it("cota, grava com a odd combinada e debita", async () => {
    const q = await builder.builderQuote(prisma, ids);
    expect(q.ok).toBe(true);
    if (!q.ok) return;
    const r = await place.placeBets(prisma, userId, {
      requestId: randomUUID(),
      policy: "none",
      selections: ids.map((selectionId) => ({ selectionId, oddMilli: 1000 })),
      mode: "builder",
      stakeCents: 1000,
      oddMilli: q.oddMilli,
    });
    expect(r).toMatchObject({ ok: true, stakeCents: 1000 });
    if (!r.ok) return;
    const bet = await prisma.bet.findUniqueOrThrow({
      where: { id: r.betIds[0]! },
      include: { legs: true },
    });
    expect(bet).toMatchObject({ kind: "BUILDER", combinedOddMilli: q.oddMilli });
    expect(bet.potentialReturnCents).toBe(Math.floor((1000 * q.oddMilli) / 1000));
    expect(bet.legs).toHaveLength(3);
  });

  it("odd vista diferente da atual volta como ODDS_CHANGED", async () => {
    const q = await builder.builderQuote(prisma, ids);
    if (!q.ok) throw new Error("sem cotação");
    const r = await place.placeBets(prisma, userId, {
      requestId: randomUUID(),
      policy: "none",
      selections: ids.map((selectionId) => ({ selectionId, oddMilli: 1000 })),
      mode: "builder",
      stakeCents: 1000,
      oddMilli: q.oddMilli + 500,
    });
    expect(r).toEqual({ ok: false, code: "ODDS_CHANGED", changes: { builder: q.oddMilli } });
  });

  it("seleções de jogos diferentes não entram", async () => {
    if (!otherEvent) return;
    const q = await builder.builderQuote(prisma, [ids[0]!, otherEvent]);
    expect(q).toEqual({ ok: false, code: "ONE_EVENT" });
  });
});
