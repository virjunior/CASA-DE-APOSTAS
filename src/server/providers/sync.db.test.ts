// Integração: providers com respostas gravadas (fetch falso), contra o Postgres do .env. Não usa rede nem chave real.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: () => {} }));

const hasDb = Boolean(process.env.DATABASE_URL);
const tag = `teste_${Date.now()}`;
const H = 3_600_000;

describe.skipIf(!hasDb)("providers (banco, fetch falso)", () => {
  let prisma: PrismaClient;
  let sync: typeof import("./sync");
  let settle: typeof import("@/server/betting/settle");
  let place: typeof import("@/server/betting/place");
  const now = new Date();
  const kickoff = new Date(now.getTime() + 5 * H);
  const calls: string[] = [];
  let userId = "";

  const oddsBody = [
    {
      id: `ev-${tag}`,
      sport_key: tag,
      sport_title: "Liga Teste",
      commence_time: kickoff.toISOString(),
      home_team: `Casa ${tag}`,
      away_team: `Fora ${tag}`,
      bookmakers: [
        {
          key: "x",
          markets: [
            {
              key: "h2h",
              outcomes: [
                { name: `Casa ${tag}`, price: 1.8 },
                { name: "Draw", price: 3.6 },
                { name: `Fora ${tag}`, price: 4.5 },
              ],
            },
            {
              key: "totals",
              outcomes: [
                { name: "Over", price: 2.0, point: 2.5 },
                { name: "Under", price: 1.8, point: 2.5 },
              ],
            },
          ],
        },
      ],
    },
  ];
  const fixturesBody = {
    response: [
      {
        fixture: { id: 1, date: kickoff.toISOString(), status: { short: "FT" } },
        teams: { home: { name: `Casa ${tag}` }, away: { name: `Fora ${tag}` } },
        goals: { home: 2, away: 1 },
        score: { fulltime: { home: 2, away: 1 } },
      },
    ],
  };
  const fakeFetch = (async (url: string | URL) => {
    const u = String(url);
    calls.push(u);
    const body = u.includes("the-odds-api") ? oddsBody : fixturesBody;
    const headers: Record<string, string> = u.includes("the-odds-api")
      ? { "x-requests-used": "12", "x-requests-remaining": "488" }
      : { "x-ratelimit-requests-remaining": "97" };
    return new Response(JSON.stringify(body), { status: 200, headers });
  }) as typeof fetch;

  beforeAll(async () => {
    process.env.ODDS_API_KEY = "chave-falsa";
    process.env.API_FOOTBALL_KEY = "chave-falsa";
    process.env.ODDS_API_SPORTS = tag;
    prisma = (await import("@/server/db/prisma")).prisma;
    sync = await import("./sync");
    settle = await import("@/server/betting/settle");
    place = await import("@/server/betting/place");
    const { openWallet } = await import("@/server/wallet/wallet");
    const u = await prisma.user.create({
      data: { name: "Teste Provider", email: `prov-${Date.now()}@teste.invalid` },
    });
    userId = u.id;
    await openWallet(prisma, userId);
  });

  afterAll(async () => {
    delete process.env.ODDS_API_KEY;
    delete process.env.API_FOOTBALL_KEY;
    delete process.env.ODDS_API_SPORTS;
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await prisma.event.deleteMany({
      where: { externalIds: { path: ["the-odds-api"], equals: `ev-${tag}` } },
    });
    await prisma.competition.deleteMany({ where: { slug: `real-${tag.replace(/_/g, "-")}` } });
    await prisma.participant.deleteMany({
      where: { name: { in: [`Casa ${tag}`, `Fora ${tag}`] } },
    });
    await prisma.providerSync.deleteMany({
      where: { OR: [{ resource: `odds:${tag}` }, { resource: { startsWith: "fixtures:" } }] },
    });
  });

  const event = () =>
    prisma.event.findFirstOrThrow({
      where: { externalIds: { path: ["the-odds-api"], equals: `ev-${tag}` } },
      include: { markets: { include: { selections: true } } },
    });

  it("importa o jogo com 1X2 do mercado e a nossa margem; grava a cota", async () => {
    const r = await sync.syncProviders(prisma, now, fakeFetch);
    expect(r.odds).toEqual([{ sport: tag, status: "ok", created: 1, updated: 0 }]);
    const ev = await event();
    expect(ev.details).toEqual({ provider: "the-odds-api" });
    const mr = ev.markets.find((m) => m.type === "MATCH_RESULT")!;
    expect(mr.source).toBe("PROVIDER");
    // Nossa margem: a soma das probabilidades implícitas fica perto de 1,06 (a da casa de origem era maior).
    const implied = mr.selections.reduce((s, x) => s + 1000 / x.oddMilli, 0);
    expect(implied).toBeGreaterThan(1.05);
    expect(implied).toBeLessThan(1.09);
    expect(ev.markets.find((m) => m.type === "BTTS")!.source).toBe("ENGINE");
    const st = await prisma.providerSync.findFirstOrThrow({ where: { resource: `odds:${tag}` } });
    expect(st).toMatchObject({ quotaUsed: 12, quotaRemaining: 488, lastError: null });
  });

  it("dentro do TTL não busca de novo", async () => {
    const before = calls.filter((c) => c.includes("the-odds-api")).length;
    const r = await sync.syncProviders(prisma, now, fakeFetch);
    expect(r.odds[0]!.status).toBe("fresh");
    expect(calls.filter((c) => c.includes("the-odds-api")).length).toBe(before);
  });

  it("resultado oficial liquida a aposta do jogo real", async () => {
    const ev = await event();
    const home = ev.markets
      .find((m) => m.type === "MATCH_RESULT")!
      .selections.find((s) => s.code === "HOME")!;
    const bet = await place.placeBets(
      prisma,
      userId,
      {
        requestId: randomUUID(),
        policy: "none",
        selections: [{ selectionId: home.id, oddMilli: home.oddMilli }],
        mode: "single",
        stakes: { [home.id]: 1000 },
      },
      now,
    );
    expect(bet.ok).toBe(true);

    const later = new Date(kickoff.getTime() + 3 * H);
    const r = await sync.syncProviders(prisma, later, fakeFetch);
    expect(r.results).toMatchObject({ finished: 1, requests: 1 });
    expect(calls.some((c) => c.includes("v3.football.api-sports.io/fixtures?date="))).toBe(true);

    await settle.settleDue(prisma, later, { userId });
    const b = await prisma.bet.findFirstOrThrow({ where: { userId } });
    expect(b.status).toBe("WON");
    expect(b.returnCents).toBe(Math.floor((1000 * home.oddMilli) / 1000));
  });
});
