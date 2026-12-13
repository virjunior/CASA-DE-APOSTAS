import { describe, expect, it } from "vitest";
import { bookByOutcome } from "./book";
import {
  checkMarketLimit,
  checkSelectionLimit,
  marketLimitCents,
  riskProfile,
  roiBps,
} from "./limits";
import { applyShift, oddShifts } from "./move";
import { DEFAULT_RISK_RULES, parseRiskRules } from "./rules";

const R = DEFAULT_RISK_RULES;
const overround = (odds: number[]) => odds.reduce((a, o) => a + 1000 / o, 0);
// 1X2 com margem de ~6%: 2,10 / 3,40 / 3,60.
const ODDS = { HOME: 2100, DRAW: 3400, AWAY: 3600 };
const market = (h: Record<keyof typeof ODDS, number>) =>
  (Object.keys(ODDS) as (keyof typeof ODDS)[]).map((id) => ({
    id,
    oddMilli: ODDS[id],
    handleCents: h[id],
  }));
const shifted = (s: Record<string, number>) =>
  (Object.keys(ODDS) as (keyof typeof ODDS)[]).map((id) => applyShift(ODDS[id], s[id]!));

describe("applyShift", () => {
  it("sem deslocamento devolve a mesma odd, mesmo fora da escada", () => {
    expect(applyShift(2157, 0)).toBe(2157);
  });
  it("aplica o deslocamento e desce para a escada", () => {
    expect(applyShift(2000, -500)).toBe(1900);
    expect(applyShift(2000, 500)).toBe(2100);
    expect(applyShift(2157, -100)).toBe(2130);
  });
  it("nunca fica abaixo da odd mínima", () => {
    expect(applyShift(1020, -1000)).toBe(1010);
  });
});

describe("oddShifts (odd que se move com o dinheiro)", () => {
  it("pouco dinheiro: nada se move", () => {
    const s = oddShifts(market({ HOME: 10_000, DRAW: 0, AWAY: 0 }), R);
    expect(s).toEqual({ HOME: 0, DRAW: 0, AWAY: 0 });
  });

  it("dinheiro na proporção da chance: nada se move", () => {
    const p = Object.values(ODDS).map((o) => 1000 / o);
    const P = p.reduce((a, x) => a + x, 0);
    const total = 1_000_000;
    const s = oddShifts(
      market({
        HOME: Math.round((total * p[0]!) / P),
        DRAW: Math.round((total * p[1]!) / P),
        AWAY: Math.round((total * p[2]!) / P),
      }),
      R,
    );
    for (const v of Object.values(s)) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });

  it("dinheiro pesado no mandante: a odd dele cai e as outras sobem", () => {
    const s = oddShifts(market({ HOME: 900_000, DRAW: 50_000, AWAY: 50_000 }), R);
    expect(s.HOME).toBeLessThan(0);
    expect(s.DRAW).toBeGreaterThan(0);
    expect(s.AWAY).toBeGreaterThan(0);
  });

  it("respeita o teto, para cima e para baixo", () => {
    const s = oddShifts(market({ HOME: 5_000_000, DRAW: 0, AWAY: 0 }), R);
    for (const v of Object.values(s)) expect(Math.abs(v)).toBeLessThanOrEqual(R.moveCapBps);
  });

  it("a margem da casa nunca cai, em qualquer distribuição de dinheiro", () => {
    const base = overround(Object.values(ODDS));
    const cases = [
      { HOME: 900_000, DRAW: 50_000, AWAY: 50_000 },
      { HOME: 0, DRAW: 0, AWAY: 3_000_000 },
      { HOME: 100_000, DRAW: 800_000, AWAY: 100_000 },
      { HOME: 30_000, DRAW: 0, AWAY: 0 },
      { HOME: 250_000, DRAW: 250_000, AWAY: 250_000 },
    ];
    for (const h of cases) {
      const odds = shifted(oddShifts(market(h), R));
      expect(overround(odds)).toBeGreaterThanOrEqual(base - 1e-9);
    }
  });

  it("mais dinheiro, mais força: com pouco além do mínimo o movimento é menor", () => {
    const small = oddShifts(market({ HOME: 30_000, DRAW: 0, AWAY: 0 }), R);
    const big = oddShifts(market({ HOME: 600_000, DRAW: 0, AWAY: 0 }), R);
    expect(small.HOME).toBeGreaterThan(big.HOME!);
  });
});

describe("perfil do apostador", () => {
  it("poucas apostas: normal, mesmo ganhando muito", () => {
    expect(riskProfile({ settledBets: 3, stakedCents: 1000, netCents: 5000 }, R).tier).toBe(
      "NORMAL",
    );
  });
  it("lucro de 10% ou mais: vigiado, limite pela metade", () => {
    const p = riskProfile({ settledBets: 20, stakedCents: 100_000, netCents: 12_000 }, R);
    expect(p).toMatchObject({ tier: "WATCH", factorBps: 5000, roiBps: 1200 });
    expect(marketLimitCents(R, p)).toBe(25_000);
  });
  it("lucro de 25% ou mais: limitado a 1/5", () => {
    const p = riskProfile({ settledBets: 20, stakedCents: 100_000, netCents: 40_000 }, R);
    expect(p.tier).toBe("SHARP");
    expect(marketLimitCents(R, p)).toBe(10_000);
  });
  it("quem perde fica normal", () => {
    expect(riskProfile({ settledBets: 50, stakedCents: 100_000, netCents: -30_000 }, R).tier).toBe(
      "NORMAL",
    );
    expect(roiBps({ settledBets: 0, stakedCents: 0, netCents: 0 })).toBe(0);
  });
});

describe("limites", () => {
  it("mercado: aceita até o limite e diz quanto ainda cabe", () => {
    expect(checkMarketLimit(30_000, 20_000, 50_000, "Resultado final")).toBeNull();
    const b = checkMarketLimit(30_000, 20_001, 50_000, "Resultado final");
    expect(b?.code).toBe("MARKET_LIMIT");
    expect(b?.message).toContain("200,00");
    expect(checkMarketLimit(50_000, 100, 50_000, "Resultado final")?.message).toContain(
      "já chegou",
    );
  });
  it("seleção: pagamento máximo da casa", () => {
    expect(checkSelectionLimit(1_000_000, 1_000_000, 2_000_000, "Mandante")).toBeNull();
    expect(checkSelectionLimit(1_000_000, 1_000_001, 2_000_000, "Mandante")?.code).toBe(
      "SELECTION_LIMIT",
    );
  });
});

describe("livro por desfecho", () => {
  it("soma o apostado e o pagamento de cada resultado, descontando cash out", () => {
    const b = bookByOutcome(
      ["HOME", "DRAW", "AWAY"],
      [
        { selectionId: "HOME", stakeCents: 10_000, potentialReturnCents: 21_000, cashedOutBps: 0 },
        {
          selectionId: "HOME",
          stakeCents: 10_000,
          potentialReturnCents: 21_000,
          cashedOutBps: 5000,
        },
        { selectionId: "AWAY", stakeCents: 5_000, potentialReturnCents: 18_000, cashedOutBps: 0 },
        { selectionId: "OUTRA", stakeCents: 999, potentialReturnCents: 9_999, cashedOutBps: 0 },
      ],
    );
    expect(b.handleCents).toBe(20_000);
    expect(b.outcomes).toEqual([
      { selectionId: "HOME", handleCents: 15_000, payoutCents: 31_500, netCents: -11_500 },
      { selectionId: "DRAW", handleCents: 0, payoutCents: 0, netCents: 20_000 },
      { selectionId: "AWAY", handleCents: 5_000, payoutCents: 18_000, netCents: 2_000 },
    ]);
    expect(b.worstNetCents).toBe(-11_500);
  });
});

describe("regras no Setting", () => {
  it("campo válido substitui, inválido cai no padrão", () => {
    const r = parseRiskRules({ moveCapBps: 500, liveDelaySeconds: -3, nada: 1 });
    expect(r.moveCapBps).toBe(500);
    expect(r.liveDelaySeconds).toBe(R.liveDelaySeconds);
    expect(parseRiskRules(null)).toEqual(R);
  });
});
