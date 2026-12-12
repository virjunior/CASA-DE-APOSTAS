import { describe, expect, it } from "vitest";
import {
  analyzeMarket,
  formatBps,
  impliedBps,
  parseOdd,
  stakeResult,
  toAmerican,
  toFractional,
} from "./odds-calc";

describe("parseOdd", () => {
  it("aceita vírgula ou ponto e até 3 casas", () => {
    expect(parseOdd("2,15")).toBe(2150);
    expect(parseOdd("2.15")).toBe(2150);
    expect(parseOdd(" 1,909 ")).toBe(1909);
    expect(parseOdd("3")).toBe(3000);
  });
  it("recusa o que não é odd", () => {
    for (const t of ["", "abc", "1", "1,00", "1,005", "-2", "2,1555", "1001", "2,1,5"]) {
      expect(parseOdd(t)).toBeNull();
    }
  });
});

describe("conversão de formatos", () => {
  it("fracionária reduzida", () => {
    expect(toFractional(2500)).toBe("3/2");
    expect(toFractional(2000)).toBe("1/1");
    expect(toFractional(1500)).toBe("1/2");
    expect(toFractional(1909)).toBe("909/1000");
    expect(toFractional(11000)).toBe("10/1");
  });
  it("americana com sinal dos dois lados de 2,00", () => {
    expect(toAmerican(2500)).toBe("+150");
    expect(toAmerican(2000)).toBe("+100");
    expect(toAmerican(1500)).toBe("−200");
    expect(toAmerican(1909)).toBe("−110");
    expect(toAmerican(1250)).toBe("−400");
  });
  it("probabilidade implícita", () => {
    expect(impliedBps(2000)).toBe(5000);
    expect(impliedBps(4000)).toBe(2500);
    expect(impliedBps(1909)).toBe(5238);
    expect(formatBps(5238)).toBe("52,4%");
    expect(formatBps(600)).toBe("6,0%");
    expect(formatBps(-35)).toBe("−0,4%");
  });
});

describe("stakeResult", () => {
  it("usa a mesma conta do bilhete (piso em centavos)", () => {
    expect(stakeResult(1000, 2150)).toEqual({ returnCents: 2150, profitCents: 1150 });
    // 3,33 × 1,909 = 6,35697 → 6,35
    expect(stakeResult(333, 1909)).toEqual({ returnCents: 635, profitCents: 302 });
  });
});

describe("analyzeMarket", () => {
  it("mercado sem margem", () => {
    const m = analyzeMarket([2000, 2000]);
    expect(m.marginBps).toBe(0);
    expect(m.fair).toEqual([
      { probBps: 5000, fairOddMilli: 2000 },
      { probBps: 5000, fairOddMilli: 2000 },
    ]);
  });
  it("1,909 / 1,909 embute ~4,8% de margem", () => {
    const m = analyzeMarket([1909, 1909]);
    expect(m.marginBps).toBe(477);
    expect(m.bookBps).toBe(10_477);
    expect(m.fair[0]!.fairOddMilli).toBe(2000);
  });
  it("1X2 com 6%: as odds justas são maiores que as publicadas", () => {
    const odds = [2100, 3300, 3600];
    const m = analyzeMarket(odds);
    expect(m.marginBps).toBeGreaterThan(500);
    m.fair.forEach((f, i) => expect(f.fairOddMilli).toBeGreaterThan(odds[i]!));
    expect(m.fair.reduce((s, f) => s + f.probBps, 0)).toBeGreaterThanOrEqual(9999);
  });
});
