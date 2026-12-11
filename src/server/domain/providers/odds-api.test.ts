import { describe, expect, it } from "vitest";
import { footballExpectedGoals, footballMarkets } from "@/server/domain/odds/models";
import {
  consensusMatchResult,
  consensusOver,
  fitFootballRatings,
  fixtureResult,
  matchFixture,
  normalizeTeam,
  type ApiFootballFixture,
  type OddsApiEvent,
} from "./odds-api";

// Formato da resposta documentada da v4 (nomes de casas trocados por genéricos).
const ev: OddsApiEvent = {
  id: "abc",
  sport_key: "soccer_epl",
  commence_time: "2026-12-12T15:00:00Z",
  home_team: "Arsenal",
  away_team: "Chelsea",
  bookmakers: [
    {
      key: "casa_a",
      markets: [
        {
          key: "h2h",
          outcomes: [
            { name: "Arsenal", price: 2.0 },
            { name: "Draw", price: 3.5 },
            { name: "Chelsea", price: 3.8 },
          ],
        },
        {
          key: "totals",
          outcomes: [
            { name: "Over", price: 1.9, point: 2.5 },
            { name: "Under", price: 1.9, point: 2.5 },
          ],
        },
      ],
    },
    {
      key: "casa_b",
      markets: [
        {
          key: "h2h",
          outcomes: [
            { name: "Arsenal", price: 2.1 },
            { name: "Draw", price: 3.4 },
            { name: "Chelsea", price: 3.6 },
          ],
        },
      ],
    },
    { key: "sem_1x2", markets: [{ key: "h2h", outcomes: [{ name: "Arsenal", price: 2 }] }] },
  ],
};

describe("consenso do The Odds API", () => {
  it("tira a margem de cada casa e faz a média (soma 1)", () => {
    const c = consensusMatchResult(ev)!;
    expect(c.books).toBe(2);
    expect(c.home + c.draw + c.away).toBeCloseTo(1, 9);
    expect(c.home).toBeGreaterThan(0.45);
    expect(c.home).toBeLessThan(0.5);
    expect(c.away).toBeLessThan(c.draw);
  });

  it("linha de gols: só casas com a mesma linha", () => {
    expect(consensusOver(ev, 250)).toBeCloseTo(0.5, 6);
    expect(consensusOver(ev, 350)).toBeNull();
  });

  it("sem casa nenhuma, sem consenso", () => {
    expect(consensusMatchResult({ ...ev, bookmakers: [] })).toBeNull();
  });
});

describe("ratings a partir do mercado", () => {
  it("reproduzem a diferença de chances", () => {
    const r = fitFootballRatings(0.55, 0.2);
    const xg = footballExpectedGoals(r.home, r.away);
    const p = footballMarkets(xg.home, xg.away);
    expect(p.home - p.away).toBeCloseTo(0.35, 2);
    expect(r.home + r.away).toBeGreaterThanOrEqual(2999);
  });
});

describe("resultado do API-Football", () => {
  const fx = (
    short: string,
    ft: [number | null, number | null],
    goals = ft,
  ): ApiFootballFixture => ({
    fixture: { id: 1, date: "2026-12-12T15:00:00+00:00", status: { short } },
    teams: { home: { name: "Arsenal FC" }, away: { name: "Chelsea" } },
    goals: { home: goals[0], away: goals[1] },
    score: { fulltime: { home: ft[0], away: ft[1] } },
  });

  it("encerrado vale o tempo normal; prorrogação não conta", () => {
    expect(fixtureResult(fx("FT", [2, 1]))).toEqual({ kind: "FINAL", home: 2, away: 1 });
    expect(fixtureResult(fx("AET", [1, 1], [2, 1]))).toEqual({ kind: "FINAL", home: 1, away: 1 });
  });
  it("adiado/cancelado anula; em andamento espera", () => {
    expect(fixtureResult(fx("PST", [null, null]))).toEqual({ kind: "VOID" });
    expect(fixtureResult(fx("2H", [1, 0]))).toEqual({ kind: "PENDING" });
  });
  it("casa o jogo pelos nomes e pelo horário", () => {
    const list = [fx("FT", [2, 1])];
    const at = new Date("2026-12-12T15:00:00Z");
    expect(matchFixture({ startsAt: at, home: "Arsenal", away: "Chelsea" }, list)).toBe(list[0]);
    expect(
      matchFixture(
        { startsAt: new Date(at.getTime() + 5 * 3_600_000), home: "Arsenal", away: "Chelsea" },
        list,
      ),
    ).toBeNull();
    expect(normalizeTeam("Grêmio FBPA")).toBe("gremio fbpa");
  });
});
