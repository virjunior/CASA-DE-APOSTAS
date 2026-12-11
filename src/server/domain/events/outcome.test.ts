import { describe, expect, it } from "vitest";
import { finalOutcome } from "./outcome";

describe("finalOutcome", () => {
  it("mesma semente, mesmo resultado", () => {
    const input = {
      sportSlug: "futebol" as const,
      simSeed: 123,
      homeRating: 1700,
      awayRating: 1650,
    };
    expect(finalOutcome(input)).toEqual(finalOutcome(input));
  });

  it("placar válido em cada esporte", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const base = { simSeed: seed, homeRating: 1500 + (seed % 300), awayRating: 1600 };
      const b = finalOutcome({ ...base, sportSlug: "basquete" });
      if (b.kind !== "MATCH") throw new Error("esperava partida");
      expect(b.home).not.toBe(b.away);

      const t = finalOutcome({ ...base, sportSlug: "tenis" });
      if (t.kind !== "MATCH") throw new Error("esperava partida");
      expect(Math.max(t.home, t.away)).toBe(2);
      expect(Math.min(t.home, t.away)).toBeLessThanOrEqual(1);

      const v = finalOutcome({ ...base, sportSlug: "volei" });
      if (v.kind !== "MATCH") throw new Error("esperava partida");
      expect(Math.max(v.home, v.away)).toBe(3);

      const m = finalOutcome({ ...base, sportSlug: "mma" });
      if (m.kind !== "MATCH") throw new Error("esperava partida");
      expect(m.home + m.away).toBe(1);
    }
  });

  it("o favorito ganha mais vezes", () => {
    let favWins = 0;
    for (let seed = 1; seed <= 2000; seed++) {
      const o = finalOutcome({
        sportSlug: "mma",
        simSeed: seed,
        homeRating: 1700,
        awayRating: 1500,
      });
      if (o.kind === "MATCH" && o.home === 1) favWins++;
    }
    // Elo +200 → ~76%.
    expect(favWins / 2000).toBeGreaterThan(0.7);
    expect(favWins / 2000).toBeLessThan(0.82);
  });

  it("páreo: todos os corredores chegam, uma vez cada", () => {
    const runners = [1, 2, 3, 4, 5, 6, 7, 8].map((number) => ({
      number,
      rating: 1400 + number * 20,
    }));
    const o = finalOutcome({ sportSlug: "turfe", simSeed: 99, runners });
    if (o.kind !== "RACE") throw new Error("esperava páreo");
    expect([...o.order].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
