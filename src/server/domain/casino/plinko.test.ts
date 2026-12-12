import { describe, expect, it } from "vitest";
import { MAX_RETURN_CENTS } from "@/server/domain/betting/slip";
import { plinkoPath } from "./draws";
import {
  PLINKO_RISKS,
  PLINKO_ROWS,
  PLINKO_RTP_BPS,
  plinkoOdds,
  plinkoOutcome,
  plinkoPayoutCents,
  plinkoRtpBps,
  plinkoTable,
  validPlinko,
} from "./plinko";

describe("plinko: tabelas", () => {
  it.each(PLINKO_ROWS.flatMap((r) => PLINKO_RISKS.map((k) => [r, k] as const)))(
    "%i linhas, risco %s: simétrica, linhas + 1 casas e retorno entre 98,5% e 99%",
    (rows, risk) => {
      const t = plinkoTable(rows, risk);
      expect(t).toHaveLength(rows + 1);
      expect(t).toEqual([...t].reverse());
      expect(t.every((x) => Number.isInteger(x) && x > 0)).toBe(true);
      const rtp = plinkoRtpBps(rows, risk);
      expect(rtp).toBeGreaterThanOrEqual(9850);
      expect(rtp).toBeLessThanOrEqual(9900);
    },
  );

  it("as chances somam 1 (C(n, k) / 2^n)", () => {
    for (const rows of PLINKO_ROWS) {
      const { counts, total } = plinkoOdds(rows);
      expect(counts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("retorno médio para o admin perto de 99%", () => {
    expect(PLINKO_RTP_BPS).toBeGreaterThanOrEqual(9850);
    expect(PLINKO_RTP_BPS).toBeLessThanOrEqual(9900);
  });

  it("aceita só as mesas que existem", () => {
    expect(validPlinko(8, "low")).toBe(true);
    expect(validPlinko(10, "low")).toBe(false);
    expect(validPlinko(16, "extremo")).toBe(false);
  });

  it("paga em centavos inteiros, para baixo, com teto", () => {
    expect(plinkoPayoutCents(1_000, 149)).toBe(1_490);
    expect(plinkoPayoutCents(333, 20)).toBe(66);
    expect(plinkoPayoutCents(1_000_000, 100_000)).toBe(MAX_RETURN_CENTS);
  });
});

describe("plinko: sorteio", () => {
  it("caminho de 0/1 com uma decisão por fileira, sempre igual para as mesmas sementes", () => {
    for (const rows of PLINKO_ROWS) {
      const p = plinkoPath("srv", "cli", 7, rows);
      expect(p).toHaveLength(rows);
      expect(p.every((x) => x === 0 || x === 1)).toBe(true);
      expect(plinkoPath("srv", "cli", 7, rows)).toEqual(p);
    }
  });

  it("a casa é o número de passos para a direita, e o multiplicador vem da tabela", () => {
    const o = plinkoOutcome(8, "high", [1, 1, 1, 1, 1, 1, 1, 1]);
    expect(o.bucket).toBe(8);
    expect(o.x100).toBe(2900);
    expect(plinkoOutcome(8, "high", [0, 1, 0, 1, 0, 1, 0, 1]).x100).toBe(20);
  });

  it("as casas sorteadas seguem a binomial (16 linhas, 100 mil bolas)", () => {
    const hits = new Array<number>(17).fill(0);
    const n = 100_000;
    for (let i = 0; i < n; i++) hits[plinkoOutcome(16, "low", plinkoPath("s", "c", i, 16)).bucket]!++;
    const { counts, total } = plinkoOdds(16);
    // Casas do meio: erro relativo pequeno; 8 tem chance de 19,6% (~19.638 bolas, desvio ~126).
    for (const k of [6, 7, 8, 9, 10]) {
      const expected = (n * counts[k]!) / total;
      expect(Math.abs(hits[k]! - expected)).toBeLessThan(5 * Math.sqrt(expected));
    }
  });

  it("retorno sorteado perto do teórico (12 linhas, risco médio, 200 mil bolas)", () => {
    let paid = 0;
    const n = 200_000;
    for (let i = 0; i < n; i++)
      paid += plinkoPayoutCents(100, plinkoOutcome(12, "medium", plinkoPath("s", "c", i, 12)).x100);
    expect(Math.abs(paid / (n * 100) - plinkoRtpBps(12, "medium") / 10_000)).toBeLessThan(0.03);
  });
});
