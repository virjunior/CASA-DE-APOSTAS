import { describe, expect, it } from "vitest";
import { finalOutcome } from "@/server/domain/events/outcome";
import { liveMarketOdds } from "./odds";
import { buildTimeline, liveStateAt } from "./timeline";

const MIN = 60_000;
const start = new Date("2026-12-11T18:00:00Z");
const at = (min: number, sec = 0) => new Date(start.getTime() + min * MIN + sec * 1000);

describe("simulador ao vivo", () => {
  it("termina exatamente no resultado final, em todos os esportes", () => {
    for (let seed = 1; seed <= 150; seed++) {
      for (const sportSlug of [
        "futebol",
        "basquete",
        "tenis",
        "volei",
        "esports",
        "mma",
      ] as const) {
        const input = {
          sportSlug,
          simSeed: seed,
          homeRating: 1600,
          awayRating: 1550,
          startsAt: start,
        };
        const t = buildTimeline(input);
        const end = liveStateAt(t, start, at(200));
        const final = finalOutcome(input);
        if (final.kind !== "MATCH") throw new Error("esperava partida");
        expect([end.home, end.away]).toEqual([final.home, final.away]);
        expect(end.ended).toBe(true);
      }
    }
  });

  it("é função pura do instante: mesmo agora, mesmo estado", () => {
    const input = {
      sportSlug: "futebol" as const,
      simSeed: 7,
      homeRating: 1700,
      awayRating: 1500,
      startsAt: start,
    };
    const a = liveStateAt(buildTimeline(input), start, at(70, 12));
    const b = liveStateAt(buildTimeline(input), start, at(70, 12));
    expect(a).toEqual(b);
  });

  it("placar nunca diminui e o relógio do futebol segue 1º tempo, intervalo, 2º tempo", () => {
    const t = buildTimeline({
      sportSlug: "futebol",
      simSeed: 99,
      homeRating: 1650,
      awayRating: 1600,
      startsAt: start,
    });
    let last = 0;
    for (let m = 0; m <= 115; m++) {
      const s = liveStateAt(t, start, at(m, 30));
      expect(s.home + s.away).toBeGreaterThanOrEqual(last);
      last = s.home + s.away;
    }
    expect(liveStateAt(t, start, at(9, 30)).clock).toBe("10'");
    expect(liveStateAt(t, start, at(50)).clock).toBe("Intervalo");
    expect(liveStateAt(t, start, at(62, 30)).clock).toBe("46'");
    expect(liveStateAt(t, start, at(111)).clock).toBe("Fim de jogo");
  });

  it("gol suspende os mercados por um minuto", () => {
    // Acha uma semente com gol.
    for (let seed = 1; seed < 50; seed++) {
      const t = buildTimeline({
        sportSlug: "futebol",
        simSeed: seed,
        homeRating: 1700,
        awayRating: 1600,
        startsAt: start,
      });
      const goal = t.incidents.find((i) => i.type === "GOAL");
      if (!goal) continue;
      const g = goal.atMs;
      const just = liveStateAt(t, start, new Date(start.getTime() + g + 1000));
      expect(just.suspended).toBe(true);
      const later = liveStateAt(t, start, new Date(start.getTime() + g + 61_000));
      const otherGoalSoon = t.incidents.some(
        (i) => (i.type === "GOAL" || i.type === "RED_CARD") && i.atMs > g && i.atMs <= g + 61_000,
      );
      if (!otherGoalSoon) expect(later.suspended).toBe(false);
      return;
    }
    throw new Error("nenhuma semente com gol");
  });
});

describe("odds ao vivo", () => {
  const market = {
    type: "MATCH_RESULT",
    lineX100: null,
    marginBps: 600,
    selections: [
      { id: "h", code: "HOME" },
      { id: "d", code: "DRAW" },
      { id: "a", code: "AWAY" },
    ],
  };
  const ctx = (home: number, away: number, progress: number) => ({
    timeline: buildTimeline({
      sportSlug: "futebol",
      simSeed: 1,
      homeRating: 1600,
      awayRating: 1600,
      startsAt: start,
    }),
    state: {
      clock: "",
      progress,
      home,
      away,
      sets: [],
      recent: [],
      suspended: false,
      ended: false,
    },
    homeRating: 1600,
    awayRating: 1600,
  });

  it("quem está na frente fica mais curto conforme o tempo passa", () => {
    const early = liveMarketOdds(market, ctx(1, 0, 0.2));
    const late = liveMarketOdds(market, ctx(1, 0, 0.8));
    expect(early.open && late.open).toBe(true);
    expect(late.odds.h!).toBeLessThan(early.odds.h!);
    expect(late.odds.a!).toBeGreaterThan(early.odds.a!);
  });

  it("mercado decidido fecha em vez de oferecer 1,01", () => {
    expect(liveMarketOdds(market, ctx(4, 0, 0.97)).open).toBe(false);
  });

  it("suspenso não tem odds", () => {
    const c = ctx(0, 0, 0.5);
    expect(liveMarketOdds(market, { ...c, state: { ...c.state, suspended: true } })).toEqual({
      open: false,
      odds: {},
    });
  });

  it("totais: com 3 gols, mais de 2,5 está decidido", () => {
    const totals = {
      type: "TOTALS",
      lineX100: 250,
      marginBps: 600,
      selections: [
        { id: "o", code: "OVER" },
        { id: "u", code: "UNDER" },
      ],
    };
    expect(liveMarketOdds(totals, ctx(2, 1, 0.5)).open).toBe(false);
    expect(liveMarketOdds(totals, ctx(1, 0, 0.5)).open).toBe(true);
  });
});
