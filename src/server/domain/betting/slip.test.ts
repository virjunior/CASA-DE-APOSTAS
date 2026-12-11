import { describe, expect, it } from "vitest";
import {
  binomial,
  combinations,
  combinedOddMilli,
  comboReturnCents,
  oddsChangeAccepted,
  parseSystem,
  quoteMultiple,
  quoteSingle,
  quoteSystem,
  SlipError,
  type Leg,
} from "./slip";

const leg = (eventId: string, oddMilli: number): Leg => ({
  selectionId: `s-${eventId}`,
  eventId,
  oddMilli,
});

describe("combinações", () => {
  it("lista as combinações em ordem", () => {
    expect(combinations(3, 2)).toEqual([
      [0, 1],
      [0, 2],
      [1, 2],
    ]);
  });
  it("bate com o binomial", () => {
    for (const [n, k] of [
      [4, 2],
      [5, 3],
      [8, 4],
    ] as const)
      expect(combinations(n, k)).toHaveLength(binomial(n, k));
    expect(binomial(8, 4)).toBe(70);
  });
});

describe("retorno de combinação", () => {
  it("multiplica sem arredondar no meio", () => {
    // 10,00 × 1,333 × 1,333 = 17,76889 → 17,76
    expect(comboReturnCents(1000, [1333, 1333])).toBe(1776);
  });
  it("odd combinada arredonda para baixo", () => {
    expect(combinedOddMilli([2000, 1500])).toBe(3000);
    expect(combinedOddMilli([1333, 1333])).toBe(1776);
  });
});

describe("simples", () => {
  it("retorno = floor(stake × odd)", () => {
    expect(quoteSingle(leg("a", 2150), 1000).potentialReturnCents).toBe(2150);
  });
  it("recusa valor abaixo do mínimo e acima do máximo", () => {
    expect(() => quoteSingle(leg("a", 2000), 99)).toThrow(SlipError);
    expect(() => quoteSingle(leg("a", 2000), 1_000_001)).toThrow(SlipError);
  });
});

describe("múltipla", () => {
  it("multiplica as odds", () => {
    const q = quoteMultiple([leg("a", 2000), leg("b", 1500), leg("c", 1800)], 1000);
    expect(q.oddMilli).toBe(5400);
    expect(q.potentialReturnCents).toBe(5400);
  });
  it("precisa de 2 seleções de eventos diferentes", () => {
    expect(() => quoteMultiple([leg("a", 2000)], 1000)).toThrow(/pelo menos 2/);
    expect(() => quoteMultiple([leg("a", 2000), leg("a", 1500)], 1000)).toThrow(/mesmo evento/);
  });
  it("limita o retorno", () => {
    const legs = Array.from({ length: 12 }, (_, i) => leg(`e${i}`, 10_000));
    expect(() => quoteMultiple(legs, 1000)).toThrow(/limite/);
  });
});

describe("sistema", () => {
  it("2/3 = 3 duplas, valor por combinação", () => {
    const q = quoteSystem([leg("a", 2000), leg("b", 3000), leg("c", 1500)], 2, 1000);
    expect(q.lines).toBe(3);
    expect(q.stakeCents).toBe(3000);
    // 10×(2×3) + 10×(2×1,5) + 10×(3×1,5) = 60 + 30 + 45 = 135,00
    expect(q.potentialReturnCents).toBe(13_500);
  });
  it("k precisa ficar entre 2 e n−1", () => {
    const legs = [leg("a", 2000), leg("b", 2000), leg("c", 2000)];
    expect(() => quoteSystem(legs, 3, 1000)).toThrow(SlipError);
    expect(() => quoteSystem(legs, 1, 1000)).toThrow(SlipError);
  });
  it("lê a notação k/n", () => {
    expect(parseSystem("3/5")).toEqual({ k: 3, n: 5 });
    expect(() => parseSystem("3-5")).toThrow(SlipError);
  });
});

describe("mudança de odd", () => {
  it("respeita a preferência", () => {
    expect(oddsChangeAccepted(2000, 2000, "none")).toBe(true);
    expect(oddsChangeAccepted(2000, 2100, "none")).toBe(false);
    expect(oddsChangeAccepted(2000, 2100, "higher")).toBe(true);
    expect(oddsChangeAccepted(2000, 1900, "higher")).toBe(false);
    expect(oddsChangeAccepted(2000, 1900, "any")).toBe(true);
  });
});
