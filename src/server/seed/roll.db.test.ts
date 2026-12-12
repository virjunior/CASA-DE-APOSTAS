// Integração: catálogo rolante contra o Postgres do .env (D35). Rodar duas vezes não duplica; a limpeza tira os
// mercados da partida antiga (o placar fica para a tabela) e apaga o páreo antigo inteiro.
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);
const DAY = 86_400_000;

describe.skipIf(!hasDb)("catálogo rolante (banco)", () => {
  let prisma: PrismaClient;
  let rollCatalog: typeof import("./roll-db").rollCatalog;
  const ids: string[] = [];

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    rollCatalog = (await import("./roll-db")).rollCatalog;
  });

  afterAll(async () => {
    await prisma.event.deleteMany({ where: { id: { in: ids } } });
  });

  it("roda duas vezes sem duplicar e deixa jogo nos próximos dias", async () => {
    const now = new Date();
    await rollCatalog(prisma, now);
    const again = await rollCatalog(prisma, now);
    expect(again.created).toBe(0);
    const ahead = await prisma.event.count({
      where: {
        startsAt: { gte: new Date(now.getTime() + 6 * DAY), lt: new Date(now.getTime() + 8 * DAY) },
      },
    });
    expect(ahead).toBeGreaterThan(0);
  });

  it("limpa o antigo sem aposta: partida fica sem mercados, páreo sai", async () => {
    const stamp = Date.now();
    const old = new Date(stamp - 30 * DAY);
    const make = async (sport: string, kind: "MATCH" | "RACE") => {
      const competition = await prisma.competition.findFirstOrThrow({
        where: { sport: { slug: sport } },
      });
      const ev = await prisma.event.create({
        data: {
          id: `rolltest_${kind}_${stamp}`,
          competitionId: competition.id,
          kind,
          startsAt: old,
          status: "FINISHED",
          homeScore: kind === "MATCH" ? 2 : null,
          awayScore: kind === "MATCH" ? 1 : null,
          simSeed: 1,
          markets: {
            create: {
              type: kind === "MATCH" ? "MONEYLINE" : "RACE_WIN",
              marginBps: 600,
              selections: {
                create: { code: "HOME", label: "Casa", oddMilli: 1900, probability: 0.5 },
              },
            },
          },
        },
      });
      ids.push(ev.id);
      return ev.id;
    };
    const match = await make("futebol", "MATCH");
    const race = await make("turfe", "RACE");

    const r = await rollCatalog(prisma, new Date());
    expect(r.deleted.markets).toBeGreaterThanOrEqual(1);
    expect(r.deleted.races).toBeGreaterThanOrEqual(1);

    const kept = await prisma.event.findUniqueOrThrow({
      where: { id: match },
      include: { markets: true },
    });
    expect(kept.markets).toHaveLength(0);
    expect([kept.homeScore, kept.awayScore]).toEqual([2, 1]);
    expect(await prisma.event.findUnique({ where: { id: race } })).toBeNull();
  });
});
