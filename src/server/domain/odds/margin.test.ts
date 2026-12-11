import { describe, expect, it } from "vitest";
import { applyMargin, applyMarginEach, ladderFloor, overroundBps, removeMargin } from "./margin";

describe("ladderFloor (escada de odds, sempre para baixo)", () => {
  it("abaixo de 10: passos de 0,01", () => {
    expect(ladderFloor(2157)).toBe(2150);
    expect(ladderFloor(9999)).toBe(9990);
  });
  it("10 a 20: passos de 0,05; 20 a 50: 0,5; 50 a 100: 1; acima: 5", () => {
    expect(ladderFloor(12340)).toBe(12300);
    expect(ladderFloor(27900)).toBe(27500);
    expect(ladderFloor(67800)).toBe(67000);
    expect(ladderFloor(233000)).toBe(230000);
  });
  it("respeita o mínimo 1,01 e o máximo 1001", () => {
    expect(ladderFloor(1004)).toBe(1010);
    expect(ladderFloor(5_000_000)).toBe(1_001_000);
  });
});

describe("applyMargin (probabilidade justa → odd com margem)", () => {
  it("cara ou coroa com 6%: 2,00 vira 1,88", () => {
    expect(applyMargin([0.5, 0.5], 600)).toEqual([1880, 1880]);
  });

  it("a margem efetiva nunca fica abaixo da pedida (arredonda contra o apostador)", () => {
    const cases = [
      [0.45, 0.27, 0.28],
      [0.8, 0.15, 0.05],
      [0.62, 0.38],
      [0.3, 0.25, 0.2, 0.15, 0.1],
    ];
    for (const probs of cases) {
      const odds = applyMargin(probs, 600);
      expect(overroundBps(odds)).toBeGreaterThanOrEqual(600);
      expect(overroundBps(odds)).toBeLessThan(900);
    }
  });

  it("probabilidades precisam somar 1 (tolerância 1e-6)", () => {
    expect(() => applyMargin([0.5, 0.4], 600)).toThrow();
  });

  it("recusa margem negativa ou absurda", () => {
    expect(() => applyMargin([0.5, 0.5], -1)).toThrow();
    expect(() => applyMargin([0.5, 0.5], 5001)).toThrow();
  });
});

describe("overroundBps", () => {
  it("1,90 / 1,90 tem 5,26% de margem", () => {
    expect(overroundBps([1900, 1900])).toBe(526);
  });
});

describe("removeMargin", () => {
  const fair = [0.55, 0.25, 0.2];

  it("proporcional: probabilidades somam 1", () => {
    const { probs } = removeMargin([1700, 3800, 4600], "proportional");
    expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });

  it("proporcional desfaz a margem proporcional (ida e volta, só sobra o arredondamento)", () => {
    const { probs } = removeMargin(applyMargin(fair, 600), "proportional");
    probs.forEach((p, i) => expect(p).toBeCloseTo(fair[i]!, 2));
  });

  it("power mantém a ordem e soma 1", () => {
    const { probs } = removeMargin(applyMargin(fair, 600), "power");
    expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(probs[0]!).toBeGreaterThan(probs[1]!);
    expect(probs[1]!).toBeGreaterThan(probs[2]!);
  });

  it("power tira mais do azarão que do favorito (viés favorito-azarão)", () => {
    const odds = [1150, 5500]; // favorito forte e azarão, margem de 5,1%
    const prop = removeMargin(odds, "proportional").probs;
    const pow = removeMargin(odds, "power").probs;
    expect(pow[0]!).toBeGreaterThan(prop[0]!);
    expect(pow[1]!).toBeLessThan(prop[1]!);
    expect(pow[0]! + pow[1]!).toBeCloseTo(1, 9);
  });

  it("informa a margem encontrada", () => {
    expect(removeMargin([1900, 1900], "proportional").overroundBps).toBe(526);
  });
});

describe("applyMarginEach (probabilidades independentes, ex.: placê)", () => {
  it("aplica a margem a cada uma sem exigir soma 1", () => {
    expect(applyMarginEach([0.5, 0.9, 0.2], 1000)).toEqual([1810, 1010, 4540]);
  });
  it("recusa probabilidade fora de (0, 1]", () => {
    expect(() => applyMarginEach([0], 600)).toThrow();
    expect(() => applyMarginEach([1.2], 600)).toThrow();
  });
});
