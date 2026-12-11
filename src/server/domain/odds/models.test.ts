import { describe, expect, it } from "vitest";
import {
  eloWinProbability,
  footballExpectedGoals,
  footballMarkets,
  harvillePlace,
  normalCdf,
  raceWinProbabilities,
  tennisBestOfThree,
  totalOverProbability,
} from "./models";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("eloWinProbability", () => {
  it("ratings iguais e sem mando: 50%", () => {
    expect(eloWinProbability(1500, 1500)).toBeCloseTo(0.5, 10);
  });
  it("400 pontos de vantagem: ~90,9%", () => {
    expect(eloWinProbability(1900, 1500)).toBeCloseTo(10 / 11, 6);
  });
  it("mando de campo soma pontos ao primeiro", () => {
    expect(eloWinProbability(1500, 1500, 100)).toBeGreaterThan(0.6);
  });
});

describe("normalCdf", () => {
  it("valores de referência", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1)).toBeCloseTo(0.1587, 3);
  });
});

describe("totalOverProbability", () => {
  it("linha na média dá 50%; linha baixa dá mais 'mais de'", () => {
    expect(totalOverProbability(220, 12, 22000)).toBeCloseTo(0.5, 6);
    expect(totalOverProbability(220, 12, 20000)).toBeGreaterThan(0.9);
  });
});

describe("futebol (Poisson)", () => {
  it("time mais forte espera mais gols", () => {
    const { home, away } = footballExpectedGoals(1700, 1450);
    expect(home).toBeGreaterThan(away);
    expect(home).toBeGreaterThan(0.3);
    expect(away).toBeGreaterThan(0.2);
  });

  it("mercados coerentes entre si", () => {
    const m = footballMarkets(1.6, 1.1);
    expect(sum([m.home, m.draw, m.away])).toBeCloseTo(1, 9);
    expect(m.home).toBeGreaterThan(m.away);
    expect(m.over[250]! + m.under[250]!).toBeCloseTo(1, 9);
    expect(m.over[150]!).toBeGreaterThan(m.over[250]!);
    expect(m.over[250]!).toBeGreaterThan(m.over[350]!);
    expect(m.bttsYes + m.bttsNo).toBeCloseTo(1, 9);
    expect(m.homeOrDraw).toBeCloseTo(m.home + m.draw, 9);
  });

  it("referência: λ=1 e λ=1 → empate 0-0 = e^-2", () => {
    const m = footballMarkets(1, 1);
    expect(m.correctScore["0-0"]).toBeCloseTo(Math.exp(-2), 9);
  });
});

describe("corrida", () => {
  it("probabilidades de vitória somam 1 e respeitam o rating", () => {
    const p = raceWinProbabilities([1600, 1500, 1500, 1400]);
    expect(sum(p)).toBeCloseTo(1, 9);
    expect(p[0]!).toBeGreaterThan(p[1]!);
    expect(p[1]!).toBeCloseTo(p[2]!, 12);
    expect(p[3]!).toBeLessThan(p[2]!);
  });

  it("Harville: chance de chegar entre os N; soma = N", () => {
    const win = [0.4, 0.3, 0.2, 0.1];
    const top2 = harvillePlace(win, 2);
    expect(sum(top2)).toBeCloseTo(2, 9);
    // 1º do cavalo 0 = 0,4; 2º = Σ p_j * p_0/(1-p_j)
    const second0 = 0.3 * (0.4 / 0.7) + 0.2 * (0.4 / 0.8) + 0.1 * (0.4 / 0.9);
    expect(top2[0]!).toBeCloseTo(0.4 + second0, 9);
    top2.forEach((p, i) => expect(p).toBeGreaterThanOrEqual(win[i]!));
  });
});

describe("tênis (melhor de 3 sets)", () => {
  it("set de 50% dá partida de 50% e 50% de chance de 3 sets", () => {
    const t = tennisBestOfThree(0.5);
    expect(t.setProbability).toBeCloseTo(0.5, 9);
    expect(t.threeSets).toBeCloseTo(0.5, 9);
  });
  it("acha o set que reproduz a chance de partida: s²(3 − 2s) = p", () => {
    const { setProbability: s, threeSets } = tennisBestOfThree(0.75);
    expect(s * s * (3 - 2 * s)).toBeCloseTo(0.75, 9);
    expect(threeSets).toBeCloseTo(2 * s * (1 - s), 9);
    expect(threeSets).toBeLessThan(0.5);
  });
});
