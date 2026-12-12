import { describe, expect, it } from "vitest";
import {
  multiplier,
  pocketColor,
  POCKETS,
  RED,
  roulettePayoutCents,
  validBet,
  WHEEL_ORDER,
  winningPockets,
  wins,
  type RouletteBet,
} from "./roulette";
import { spinPocket } from "./draws";

const ALL_BETS: RouletteBet[] = [
  ...Array.from({ length: POCKETS }, (_, n) => ({ kind: "straight" as const, n })),
  { kind: "red" },
  { kind: "black" },
  { kind: "even" },
  { kind: "odd" },
  { kind: "low" },
  { kind: "high" },
  ...([1, 2, 3] as const).flatMap((n) => [
    { kind: "dozen" as const, n },
    { kind: "column" as const, n },
  ]),
];

describe("roleta europeia: regras", () => {
  it("roda tem as 37 casas uma vez só, alternando vermelho e preto", () => {
    expect([...WHEEL_ORDER].sort((a, b) => a - b)).toEqual(
      Array.from({ length: POCKETS }, (_, i) => i),
    );
    for (let i = 1; i < WHEEL_ORDER.length - 1; i++)
      expect(pocketColor(WHEEL_ORDER[i]!)).not.toBe(pocketColor(WHEEL_ORDER[i + 1]!));
    expect(RED.size).toBe(18);
  });

  it("cada tipo de aposta cobre o número certo de casas", () => {
    expect(winningPockets({ kind: "straight", n: 0 })).toBe(1);
    expect(winningPockets({ kind: "red" })).toBe(18);
    expect(winningPockets({ kind: "even" })).toBe(18);
    expect(winningPockets({ kind: "high" })).toBe(18);
    expect(winningPockets({ kind: "dozen", n: 2 })).toBe(12);
    expect(winningPockets({ kind: "column", n: 3 })).toBe(12);
  });

  it("zero derruba as apostas de fora; casos de borda das dúzias e colunas", () => {
    for (const b of ALL_BETS.filter((b) => b.kind !== "straight")) expect(wins(b, 0)).toBe(false);
    expect(wins({ kind: "dozen", n: 1 }, 12)).toBe(true);
    expect(wins({ kind: "dozen", n: 2 }, 13)).toBe(true);
    expect(wins({ kind: "column", n: 1 }, 34)).toBe(true);
    expect(wins({ kind: "column", n: 3 }, 36)).toBe(true);
    expect(wins({ kind: "low" }, 18)).toBe(true);
    expect(wins({ kind: "high" }, 19)).toBe(true);
  });

  it("RTP exato de toda aposta é 36/37 (enumerando as 37 casas)", () => {
    for (const b of ALL_BETS) {
      let back = 0;
      for (let n = 0; n < POCKETS; n++)
        back += roulettePayoutCents([{ bet: b, stakeCents: 100 }], n);
      expect(back / (100 * POCKETS)).toBeCloseTo(36 / 37, 12);
    }
  });

  it("paga aposta × multiplicador, somando várias fichas", () => {
    const chips = [
      { bet: { kind: "straight", n: 17 } as const, stakeCents: 500 },
      { bet: { kind: "black" } as const, stakeCents: 1000 },
      { bet: { kind: "red" } as const, stakeCents: 1000 },
    ];
    expect(roulettePayoutCents(chips, 17)).toBe(500 * 36 + 1000 * 2);
    expect(roulettePayoutCents(chips, 0)).toBe(0);
    expect(multiplier({ kind: "dozen", n: 1 })).toBe(3);
  });

  it("recusa aposta fora da mesa", () => {
    expect(validBet({ kind: "straight", n: 37 })).toBe(false);
    expect(validBet({ kind: "straight", n: -1 })).toBe(false);
    expect(validBet({ kind: "straight", n: 1.5 })).toBe(false);
    expect(validBet({ kind: "dozen", n: 4 as 1 })).toBe(false);
    expect(validBet({ kind: "column", n: 3 })).toBe(true);
  });
});

describe("roleta europeia: sorteio", () => {
  it("é reprodutível pelas sementes", () => {
    expect(spinPocket("s", "c", 5)).toBe(spinPocket("s", "c", 5));
  });

  it("estatístico: 74 mil giros dão casas uniformes e RTP perto de 97,3%", () => {
    const spins = 74_000;
    const counts = new Array<number>(POCKETS).fill(0);
    let back = 0;
    for (let nonce = 0; nonce < spins; nonce++) {
      const n = spinPocket("semente-do-teste", "jogador", nonce);
      counts[n]!++;
      back += roulettePayoutCents([{ bet: { kind: "red" }, stakeCents: 1 }], n);
    }
    // Qui-quadrado com 36 graus de liberdade: 70 fica muito acima do p = 0,001 (≈ 67,98).
    const expected = spins / POCKETS;
    const chi2 = counts.reduce((a, c) => a + (c - expected) ** 2 / expected, 0);
    expect(chi2).toBeLessThan(70);
    // Desvio-padrão do RTP no vermelho com 74 mil giros ≈ 0,37 p.p.; 1,5 p.p. é folga de 4 desvios.
    expect(Math.abs(back / spins - 36 / 37)).toBeLessThan(0.015);
  });
});
