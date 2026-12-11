// Integração: roda contra o Postgres do .env com o seed carregado (`pnpm db:seed`). Sem DATABASE_URL, é pulado.
// Cria um jogo próprio (para não mexer nos do seed), aposta antes do início e liquida depois do fim.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { finalOutcome } from "@/server/domain/events/outcome";

const hasDb = Boolean(process.env.DATABASE_URL);
const HOUR = 3_600_000;

describe.skipIf(!hasDb)("liquidar apostas (banco)", () => {
  let prisma: PrismaClient;
  let settle: typeof import("./settle");
  let place: typeof import("./place");
  let userId: string;
  let eventId: string;
  const startsAt = new Date(Date.now() - 3 * HOUR);
  const before = new Date(startsAt.getTime() - HOUR);
  const after = new Date(startsAt.getTime() + 3 * HOUR);
  const sel: Record<string, { id: string; oddMilli: number }> = {};
  let score: { home: number; away: number };

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    settle = await import("./settle");
    place = await import("./place");
    const { openWallet } = await import("@/server/wallet/wallet");

    const user = await prisma.user.create({
      data: { name: "Teste Liquidação", email: `liquida-${Date.now()}@teste.invalid` },
    });
    userId = user.id;
    await openWallet(prisma, userId);

    const teams = await prisma.participant.findMany({
      where: { sport: { slug: "futebol" }, kind: "TEAM" },
      take: 2,
      orderBy: { id: "asc" },
    });
    const comp = await prisma.competition.findFirstOrThrow({
      where: { sport: { slug: "futebol" } },
    });
    const simSeed = 424242;
    const event = await prisma.event.create({
      data: {
        competitionId: comp.id,
        startsAt,
        simSeed,
        participants: {
          create: [
            { participantId: teams[0]!.id, role: "HOME" },
            { participantId: teams[1]!.id, role: "AWAY" },
          ],
        },
        markets: {
          create: [
            {
              type: "MATCH_RESULT",
              marginBps: 600,
              selections: {
                create: [
                  { code: "HOME", label: "Casa", oddMilli: 2100, probability: 0.45 },
                  { code: "DRAW", label: "Empate", oddMilli: 3300, probability: 0.28 },
                  { code: "AWAY", label: "Fora", oddMilli: 3600, probability: 0.27 },
                ],
              },
            },
            {
              type: "TOTALS",
              lineX100: 250,
              marginBps: 600,
              selections: {
                create: [
                  { code: "OVER", label: "Mais de 2,5", oddMilli: 1900, probability: 0.5 },
                  { code: "UNDER", label: "Menos de 2,5", oddMilli: 1900, probability: 0.5 },
                ],
              },
            },
          ],
        },
      },
      include: { markets: { include: { selections: true } } },
    });
    eventId = event.id;
    for (const m of event.markets)
      for (const s of m.selections) sel[`${m.type}:${s.code}`] = { id: s.id, oddMilli: s.oddMilli };

    const o = finalOutcome({
      sportSlug: "futebol",
      simSeed,
      homeRating: teams[0]!.rating,
      awayRating: teams[1]!.rating,
    });
    if (o.kind !== "MATCH") throw new Error("esperava partida");
    score = o;
  });

  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    if (eventId) await prisma.event.delete({ where: { id: eventId } });
  });

  const balance = async () =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;
  const bet = async (keys: string[], mode: "single" | "multiple") => {
    const selections = keys.map((k) => ({ selectionId: sel[k]!.id, oddMilli: sel[k]!.oddMilli }));
    const r = await place.placeBets(
      prisma,
      userId,
      mode === "single"
        ? {
            requestId: randomUUID(),
            policy: "none",
            selections,
            mode,
            stakes: { [selections[0]!.selectionId]: 1000 },
          }
        : { requestId: randomUUID(), policy: "none", selections, mode, stakeCents: 1000 },
      before,
    );
    if (!r.ok) throw new Error(`aposta recusada: ${r.code}`);
    return r.betIds[0]!;
  };

  it("paga quem acertou, uma vez só, e grava placar e resultados", async () => {
    const winner = score.home > score.away ? "HOME" : score.home < score.away ? "AWAY" : "DRAW";
    const over = score.home + score.away > 2;
    const winId = await bet([`MATCH_RESULT:${winner}`], "single");
    const loseId = await bet([`MATCH_RESULT:${winner === "HOME" ? "AWAY" : "HOME"}`], "single");
    const totalsId = await bet([`TOTALS:${over ? "OVER" : "UNDER"}`], "single");

    // Antes do fim, nada muda.
    expect(await settle.settleDue(prisma, new Date(startsAt.getTime() + HOUR), { userId })).toEqual(
      {
        events: 0,
        bets: 0,
      },
    );

    const start = await balance();
    const report = await settle.settleDue(prisma, after, { userId });
    expect(report.events).toBe(1);
    expect(report.bets).toBe(3);

    const ev = await prisma.event.findUniqueOrThrow({ where: { id: eventId } });
    expect(ev).toMatchObject({ status: "FINISHED", homeScore: score.home, awayScore: score.away });

    const won = await prisma.bet.findUniqueOrThrow({ where: { id: winId } });
    const expected = Math.floor((1000 * sel[`MATCH_RESULT:${winner}`]!.oddMilli) / 1000);
    expect(won).toMatchObject({ status: "WON", returnCents: expected });
    expect(await prisma.bet.findUniqueOrThrow({ where: { id: loseId } })).toMatchObject({
      status: "LOST",
      returnCents: 0,
    });
    const totals = await prisma.bet.findUniqueOrThrow({ where: { id: totalsId } });
    expect(totals).toMatchObject({ status: "WON", returnCents: 1900 });

    expect(await balance()).toBe(start + expected + totals.returnCents!);
    const payouts = await prisma.ledgerEntry.findMany({ where: { refId: winId, type: "PAYOUT" } });
    expect(payouts).toHaveLength(1);

    // Rodar de novo (ou em paralelo) não paga outra vez.
    const again = await Promise.all([
      settle.settleDue(prisma, after, { userId }),
      settle.settleDue(prisma, after, { userId }),
    ]);
    expect(again.map((r) => r.bets)).toEqual([0, 0]);
    expect(await balance()).toBe(start + expected + totals.returnCents!);
  });
});
