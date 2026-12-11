// Integração: roda contra o Postgres do .env com o seed carregado. Sem DATABASE_URL, é pulado.
// Jogo próprio que já terminou pelo relógio; as apostas e os cash outs acontecem "antes" (parâmetro now).
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { finalOutcome } from "@/server/domain/events/outcome";

const hasDb = Boolean(process.env.DATABASE_URL);
const HOUR = 3_600_000;

describe.skipIf(!hasDb)("cash out (banco)", () => {
  let prisma: PrismaClient;
  let cash: typeof import("./cashout");
  let settle: typeof import("./settle");
  let place: typeof import("./place");
  let userId: string;
  let eventId: string;
  const startsAt = new Date(Date.now() - 3 * HOUR);
  const before = new Date(startsAt.getTime() - HOUR);
  const after = new Date(startsAt.getTime() + 3 * HOUR);
  const sel: Record<string, { id: string; oddMilli: number }> = {};
  let winner: "HOME" | "DRAW" | "AWAY";

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    cash = await import("./cashout");
    settle = await import("./settle");
    place = await import("./place");
    const { openWallet } = await import("@/server/wallet/wallet");

    const user = await prisma.user.create({
      data: { name: "Teste Cash out", email: `cashout-${Date.now()}@teste.invalid` },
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
    const simSeed = 777001;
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
          ],
        },
      },
      include: { markets: { include: { selections: true } } },
    });
    eventId = event.id;
    for (const s of event.markets[0]!.selections) sel[s.code] = { id: s.id, oddMilli: s.oddMilli };
    const o = finalOutcome({
      sportSlug: "futebol",
      simSeed,
      homeRating: teams[0]!.rating,
      awayRating: teams[1]!.rating,
    });
    if (o.kind !== "MATCH") throw new Error("esperava partida");
    winner = o.home > o.away ? "HOME" : o.home < o.away ? "AWAY" : "DRAW";
  });

  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
    if (eventId) await prisma.event.delete({ where: { id: eventId } });
  });

  const balance = async () =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;
  const bet = async (code: string) => {
    const s = sel[code]!;
    const r = await place.placeBets(
      prisma,
      userId,
      {
        requestId: randomUUID(),
        policy: "none",
        selections: [{ selectionId: s.id, oddMilli: s.oddMilli }],
        mode: "single",
        stakes: { [s.id]: 1000 },
      },
      before,
    );
    if (!r.ok) throw new Error(`aposta recusada: ${r.code}`);
    return r.betIds[0]!;
  };

  it("valor menor que o visto não encerra; encerrar tudo paga uma vez só", async () => {
    const id = await bet("DRAW");
    // Odd igual à da aposta: vale o que foi apostado (10,00).
    expect(
      await cash.cashOut(
        prisma,
        userId,
        { betId: id, fractionBps: 10_000, seenValueCents: 1001 },
        before,
      ),
    ).toEqual({ ok: false, code: "VALUE_CHANGED", valueCents: 1000 });

    const start = await balance();
    const both = await Promise.all([
      cash.cashOut(
        prisma,
        userId,
        { betId: id, fractionBps: 10_000, seenValueCents: 1000 },
        before,
      ),
      cash.cashOut(
        prisma,
        userId,
        { betId: id, fractionBps: 10_000, seenValueCents: 1000 },
        before,
      ),
    ]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(await balance()).toBe(start + 1000);
    expect(await prisma.bet.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: "CASHED_OUT",
      returnCents: 1000,
      cashedOutBps: 10_000,
    });
    const ledger = await prisma.ledgerEntry.findMany({
      where: { type: "CASHOUT", refType: "CashOut", wallet: { userId } },
    });
    expect(ledger).toHaveLength(1);

    // Outra pessoa não encerra aposta alheia.
    expect(
      await cash.cashOut(
        prisma,
        "ninguem",
        { betId: id, fractionBps: 10_000, seenValueCents: 1 },
        before,
      ),
    ).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("encerra metade e a liquidação paga só a outra metade", async () => {
    const id = await bet(winner);
    const odd = sel[winner]!.oddMilli;
    const start = await balance();
    const half = await cash.cashOut(
      prisma,
      userId,
      { betId: id, fractionBps: 5_000, seenValueCents: 1000 },
      before,
    );
    expect(half).toEqual({ ok: true, amountCents: 500, full: false });
    expect(await prisma.bet.findUniqueOrThrow({ where: { id } })).toMatchObject({
      status: "OPEN",
      cashedOutBps: 5_000,
    });

    await settle.settleDue(prisma, after, { userId });
    const settled = await prisma.bet.findUniqueOrThrow({ where: { id } });
    const rest = Math.floor((Math.floor((1000 * odd) / 1000) * 5_000) / 10_000);
    expect(settled).toMatchObject({ status: "WON", returnCents: rest });
    expect(await balance()).toBe(start + 500 + rest);
  });
});
