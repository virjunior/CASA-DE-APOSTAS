import { describe, expect, it } from "vitest";
import {
  bySport,
  dailySeries,
  exposureBySelection,
  paidCents,
  summarize,
  theoreticalHoldPpm,
  type SettledBet,
} from "./metrics";

const now = new Date("2026-12-11T15:00:00Z");
const bet = (o: Partial<SettledBet>): SettledBet => ({
  kind: "SINGLE",
  stakeCents: 1000,
  returnCents: 0,
  status: "LOST",
  cashOutCents: 0,
  settledAt: now,
  sport: "futebol",
  legMarginsBps: [600],
  ...o,
});

describe("paidCents", () => {
  it("soma o cash out parcial ao prêmio, mas não duplica no encerramento total", () => {
    expect(paidCents(bet({ status: "WON", returnCents: 900, cashOutCents: 500 }))).toBe(1400);
    expect(paidCents(bet({ status: "CASHED_OUT", returnCents: 1200, cashOutCents: 1200 }))).toBe(
      1200,
    );
  });
});

describe("theoreticalHoldPpm", () => {
  it("6% de margem retém 6/106 na simples", () => {
    expect(theoreticalHoldPpm({ kind: "SINGLE", legMarginsBps: [600] })).toBe(56604);
  });
  it("múltipla compõe as retenções", () => {
    const h = 600 / 10600;
    expect(theoreticalHoldPpm({ kind: "MULTIPLE", legMarginsBps: [600, 600] })).toBe(
      Math.round((1 - (1 - h) ** 2) * 1e6),
    );
  });
  it("criar aposta usa a margem própria de 10%", () => {
    expect(theoreticalHoldPpm({ kind: "BUILDER", legMarginsBps: [600, 600, 600] })).toBe(90909);
  });
});

describe("summarize", () => {
  it("volume, pago, GGR, payout e margens", () => {
    const s = summarize([
      bet({ status: "WON", returnCents: 2000 }),
      bet({ status: "LOST" }),
      bet({ status: "LOST" }),
      bet({ status: "VOID", returnCents: 1000 }),
    ]);
    expect(s).toMatchObject({
      count: 4,
      handleCents: 4000,
      paidCents: 3000,
      ggrCents: 1000,
      payoutBps: 7500,
      realMarginBps: 2500,
      theoreticalMarginBps: 566,
    });
  });
  it("sem volume não divide por zero", () => {
    expect(summarize([])).toMatchObject({
      payoutBps: null,
      realMarginBps: null,
      theoreticalMarginBps: null,
    });
  });
});

describe("dailySeries e bySport", () => {
  it("zera os dias vazios e agrupa no fuso de Brasília", () => {
    const s = dailySeries(
      [
        bet({ settledAt: new Date("2026-12-11T02:00:00Z") }), // 23h do dia 10 em Brasília
        bet({ settledAt: now, status: "WON", returnCents: 3000 }),
      ],
      now,
      3,
    );
    expect(s.map((p) => p.day)).toEqual(["2026-12-09", "2026-12-10", "2026-12-11"]);
    expect(s[1]).toMatchObject({ handleCents: 1000, ggrCents: 1000 });
    expect(s[2]).toMatchObject({ handleCents: 1000, ggrCents: -2000 });
  });
  it("ordena esportes por volume", () => {
    const r = bySport([bet({ sport: "tenis" }), bet({ sport: "futebol", stakeCents: 5000 })]);
    expect(r.map((x) => x.sport)).toEqual(["futebol", "tenis"]);
  });
});

describe("exposureBySelection", () => {
  it("soma o que ainda pode sair, descontando a parte encerrada", () => {
    const e = exposureBySelection([
      { potentialReturnCents: 3000, cashedOutBps: 0, selectionIds: ["a"] },
      { potentialReturnCents: 10000, cashedOutBps: 5000, selectionIds: ["a", "b"] },
    ]);
    expect(e.get("a")).toEqual({ liabilityCents: 8000, bets: 2 });
    expect(e.get("b")).toEqual({ liabilityCents: 5000, bets: 1 });
  });
});
