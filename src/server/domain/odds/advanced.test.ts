import { describe, expect, it } from "vitest";
import { settleSelection } from "@/server/domain/betting/settle";
import { finalOutcome } from "@/server/domain/events/outcome";
import { buildTimeline } from "@/server/domain/live/timeline";
import {
  anytimeScorerProbability,
  asianProbabilities,
  balancedAsianLine,
  builderProbability,
  CARDS_LINE,
  CARDS_MEAN,
  CORNERS_LINE,
  CORNERS_MEAN,
  CORRECT_SCORES,
  correctScoreProbabilities,
  goalScorers,
  MMA_METHOD_SHARE,
  mmaMethod,
  poissonOver,
  quoteBuilder,
  scoreGrid,
  squadFor,
} from "./advanced";
import { footballAdvancedMarkets, mmaMethodMarket } from "./markets";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const grid = scoreGrid(1.6, 1.1);
const cell = (pred: (h: number, a: number) => boolean) => {
  let p = 0;
  grid.forEach((row, h) => row.forEach((x, a) => pred(h, a) && (p += x)));
  return p;
};

describe("mercados avançados", () => {
  it("grade de placares soma 1 e placar exato também", () => {
    expect(sum(grid.flat())).toBeCloseTo(1, 9);
    expect(sum(Object.values(correctScoreProbabilities(grid)))).toBeCloseTo(1, 6);
  });

  it("asiático −0,5 é a vitória do mandante; a linha escolhida fica perto de 50%", () => {
    expect(asianProbabilities(grid, -50).home).toBeCloseTo(
      cell((h, a) => h > a),
      9,
    );
    const line = balancedAsianLine(grid);
    expect(Math.abs(line % 25)).toBe(0);
    expect(Math.abs(asianProbabilities(grid, line).home - 0.5)).toBeLessThan(0.08);
  });

  it("asiático 0 (empate devolve): sem empate na conta", () => {
    const p = asianProbabilities(grid, 0);
    const hw = cell((h, a) => h > a);
    const aw = cell((h, a) => h < a);
    expect(p.home).toBeCloseTo(hw / (hw + aw), 9);
  });

  it("artilheiros: fixos por time, três nomes diferentes, gols divididos na proporção", () => {
    const sq = squadFor("time-x");
    expect(squadFor("time-x")).toEqual(sq);
    expect(new Set(sq.map((s) => s.name)).size).toBe(3);
    const counts = new Map<string | null, number>();
    for (let seed = 1; seed <= 4000; seed++)
      for (const c of goalScorers(seed, 1, sq, "HOME")) counts.set(c, (counts.get(c) ?? 0) + 1);
    expect(counts.get(sq[0]!.code)! / 4000).toBeCloseTo(0.3, 1);
    expect(anytimeScorerProbability(1.5, 0.3)).toBeCloseTo(1 - Math.exp(-0.45), 12);
  });

  it("escanteios e cartões: odds batem com o que o simulador sorteia", () => {
    let corners = 0;
    let cards = 0;
    const N = 3000;
    for (let seed = 1; seed <= N; seed++) {
      const t = buildTimeline({
        sportSlug: "futebol",
        simSeed: seed,
        startsAt: new Date(0),
        homeRating: 1550,
        awayRating: 1500,
      });
      const n = (...ty: string[]) => t.incidents.filter((i) => ty.includes(i.type)).length;
      if (n("CORNER") * 100 > CORNERS_LINE) corners++;
      if (n("YELLOW_CARD", "RED_CARD") * 100 > CARDS_LINE) cards++;
    }
    expect(Math.abs(corners / N - poissonOver(CORNERS_MEAN, CORNERS_LINE))).toBeLessThan(0.03);
    expect(Math.abs(cards / N - poissonOver(CARDS_MEAN, CARDS_LINE))).toBeLessThan(0.03);
  });

  it("MMA: método sai na proporção e o mercado soma 1", () => {
    let ko = 0;
    for (let s = 1; s <= 5000; s++) if (mmaMethod(s) === "KO") ko++;
    expect(ko / 5000).toBeCloseTo(MMA_METHOD_SHARE.KO, 1);
    const m = mmaMethodMarket({ name: "A", rating: 1600 }, { name: "B", rating: 1500 }, 0.64, 600);
    expect(sum(m.selections.map((s) => s.probability))).toBeCloseTo(1, 9);
    expect(m.selections).toHaveLength(6);
  });

  it("mercados do futebol saem completos e com odd válida", () => {
    const ms = footballAdvancedMarkets(
      { id: "h", name: "Casa", rating: 1600 },
      { id: "a", name: "Fora", rating: 1500 },
      600,
    );
    expect(ms.map((m) => m.type)).toEqual([
      "ASIAN_HANDICAP",
      "CORRECT_SCORE",
      "CORNERS_TOTAL",
      "CARDS_TOTAL",
      "PLAYER_TO_SCORE",
    ]);
    for (const m of ms)
      for (const s of m.selections) expect(s.oddMilli).toBeGreaterThanOrEqual(1010);
  });
});

describe("criar aposta (probabilidade conjunta)", () => {
  const scorer = () => null;
  it("uma perna = a probabilidade do mercado", () => {
    expect(
      builderProbability(
        1.6,
        1.1,
        [{ type: "MATCH_RESULT", lineX100: null, code: "HOME" }],
        scorer,
      ),
    ).toBeCloseTo(
      cell((h, a) => h > a),
      9,
    );
  });

  it("vitória + mais de 2,5 andam juntas: conjunta maior que o produto", () => {
    const home = cell((h, a) => h > a);
    const over = cell((h, a) => h + a > 2.5);
    const joint = builderProbability(
      1.6,
      1.1,
      [
        { type: "MATCH_RESULT", lineX100: null, code: "HOME" },
        { type: "TOTALS", lineX100: 250, code: "OVER" },
      ],
      scorer,
    )!;
    expect(joint).toBeCloseTo(
      cell((h, a) => h > a && h + a > 2.5),
      9,
    );
    expect(joint).toBeGreaterThan(home * over);
  });

  it("combinação impossível dá zero; mercado de fora não entra", () => {
    expect(
      builderProbability(
        1.6,
        1.1,
        [
          { type: "MATCH_RESULT", lineX100: null, code: "HOME" },
          { type: "CORRECT_SCORE", lineX100: null, code: "0-1" },
        ],
        scorer,
      ),
    ).toBe(0);
    expect(
      builderProbability(
        1.6,
        1.1,
        [{ type: "ASIAN_HANDICAP", lineX100: -25, code: "HOME" }],
        scorer,
      ),
    ).toBeNull();
  });

  it("escanteios multiplicam; artilheiro depende dos gols do time", () => {
    const p = builderProbability(
      1.6,
      1.1,
      [
        { type: "MATCH_RESULT", lineX100: null, code: "HOME" },
        { type: "CORNERS_TOTAL", lineX100: 950, code: "OVER" },
      ],
      scorer,
    )!;
    expect(p).toBeCloseTo(cell((h, a) => h > a) * poissonOver(CORNERS_MEAN, 950), 9);
    const alone = builderProbability(
      1.6,
      1.1,
      [{ type: "PLAYER_TO_SCORE", lineX100: null, code: "P" }],
      () => ({ side: "HOME", share: 0.3 }),
    )!;
    expect(alone).toBeCloseTo(anytimeScorerProbability(1.6, 0.3), 3);
  });
});

describe("liquidação dos mercados avançados", () => {
  const o = { kind: "MATCH" as const, home: 2, away: 1 };
  it("escanteios, cartões, artilheiro, placar 'outro' e método", () => {
    const ex = { corners: 11, cards: 3, scorers: new Set(["PLAYER:h:0"]), method: "SUB" };
    expect(settleSelection({ type: "CORNERS_TOTAL", lineX100: 950 }, "OVER", o, ex)).toBe("WIN");
    expect(settleSelection({ type: "CARDS_TOTAL", lineX100: 350 }, "OVER", o, ex)).toBe("LOSE");
    expect(settleSelection({ type: "PLAYER_TO_SCORE", lineX100: null }, "PLAYER:h:0", o, ex)).toBe(
      "WIN",
    );
    expect(settleSelection({ type: "PLAYER_TO_SCORE", lineX100: null }, "PLAYER:h:1", o, ex)).toBe(
      "LOSE",
    );
    expect(settleSelection({ type: "CORRECT_SCORE", lineX100: null }, "OUTRO", o, ex)).toBe("LOSE");
    expect(
      settleSelection({ type: "CORRECT_SCORE", lineX100: null }, "OUTRO", { ...o, home: 5 }, ex),
    ).toBe("WIN");
    expect(
      settleSelection(
        { type: "METHOD_OF_VICTORY", lineX100: null },
        "HOME:SUB",
        { ...o, home: 1, away: 0 },
        ex,
      ),
    ).toBe("WIN");
    // Sem os dados extras, fica pendente em vez de pagar ou perder por engano.
    expect(settleSelection({ type: "CORNERS_TOTAL", lineX100: 950 }, "OVER", o)).toBeNull();
  });

  it("o placar exato liquida igual ao resultado da semente", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const out = finalOutcome({
        sportSlug: "futebol",
        simSeed: seed,
        homeRating: 1500,
        awayRating: 1500,
      });
      if (out.kind !== "MATCH") throw new Error();
      const score = `${out.home}-${out.away}`;
      const code = (CORRECT_SCORES as readonly string[]).includes(score) ? score : "OUTRO";
      expect(settleSelection({ type: "CORRECT_SCORE", lineX100: null }, code, out)).toBe("WIN");
    }
  });
});

describe("quoteBuilder", () => {
  const home = { id: "casa", rating: 1600 };
  const away = { id: "fora", rating: 1500 };
  const leg = (marketId: string, type: string, code: string, lineX100: number | null = null) => ({
    marketId,
    type,
    code,
    lineX100,
  });

  it("vitória + mais de 2,5 paga menos que o produto (correlação positiva)", () => {
    const q = quoteBuilder({
      home,
      away,
      legs: [leg("m1", "MATCH_RESULT", "HOME"), leg("m2", "TOTALS", "OVER", 250)],
    });
    expect(q.ok).toBe(true);
    if (!q.ok) return;
    const pHome = builderProbability(
      1.6,
      1.1,
      [{ type: "MATCH_RESULT", code: "HOME", lineX100: null }],
      () => null,
    )!;
    const pOver = builderProbability(
      1.6,
      1.1,
      [{ type: "TOTALS", code: "OVER", lineX100: 250 }],
      () => null,
    )!;
    const pBoth = builderProbability(
      1.6,
      1.1,
      [
        { type: "MATCH_RESULT", code: "HOME", lineX100: null },
        { type: "TOTALS", code: "OVER", lineX100: 250 },
      ],
      () => null,
    )!;
    expect(pBoth).toBeGreaterThan(pHome * pOver);
  });

  it("combinação impossível não tem odd", () => {
    const q = quoteBuilder({
      home,
      away,
      legs: [leg("m1", "CORRECT_SCORE", "0-0"), leg("m2", "BTTS", "YES")],
    });
    expect(q).toEqual({ ok: false, code: "IMPOSSIBLE" });
  });

  it("barra mercado repetido, mercado fora da lista e quantidade", () => {
    expect(quoteBuilder({ home, away, legs: [leg("m1", "MATCH_RESULT", "HOME")] }).ok).toBe(false);
    expect(
      quoteBuilder({
        home,
        away,
        legs: [
          leg("m1", "PLAYER_TO_SCORE", "PLAYER:casa:0"),
          leg("m1", "PLAYER_TO_SCORE", "PLAYER:casa:1"),
        ],
      }),
    ).toEqual({ ok: false, code: "SAME_MARKET" });
    expect(
      quoteBuilder({
        home,
        away,
        legs: [leg("m1", "ASIAN_HANDICAP", "HOME", -25), leg("m2", "BTTS", "YES")],
      }),
    ).toEqual({ ok: false, code: "NOT_ALLOWED" });
    expect(
      quoteBuilder({
        home,
        away,
        legs: [leg("m1", "PLAYER_TO_SCORE", "PLAYER:outro:0"), leg("m2", "BTTS", "YES")],
      }),
    ).toEqual({ ok: false, code: "NOT_ALLOWED" });
  });

  it("artilheiro da casa + vitória da casa: odd válida na escada", () => {
    const q = quoteBuilder({
      home,
      away,
      legs: [
        leg("m1", "PLAYER_TO_SCORE", "PLAYER:casa:0"),
        leg("m2", "MATCH_RESULT", "HOME"),
        leg("m3", "CORNERS_TOTAL", "OVER", CORNERS_LINE),
      ],
    });
    expect(q.ok).toBe(true);
    if (q.ok) expect(q.oddMilli).toBeGreaterThan(2000);
  });
});
