import { describe, expect, it } from "vitest";
import type { Outcome } from "@/server/domain/events/outcome";
import { asianResult, lineReturnCents, settleBet, settleSelection } from "./settle";

const score = (home: number, away: number): Outcome => ({ kind: "MATCH", home, away });

describe("asianResult", () => {
  it("linha inteira e meia linha: ganha, perde ou devolve", () => {
    expect(asianResult(50)).toBe("WIN");
    expect(asianResult(-50)).toBe("LOSE");
    expect(asianResult(0)).toBe("VOID");
    expect(asianResult(100)).toBe("WIN");
  });
  it("linha de quarto: meia vitória e meia derrota", () => {
    expect(asianResult(25)).toBe("HALF_WIN");
    expect(asianResult(-25)).toBe("HALF_LOSE");
    expect(asianResult(75)).toBe("WIN");
    expect(asianResult(-75)).toBe("LOSE");
  });
});

describe("settleSelection", () => {
  it("1X2, vencedor sem empate e dupla chance", () => {
    const mr = { type: "MATCH_RESULT", lineX100: null };
    expect(settleSelection(mr, "HOME", score(2, 1))).toBe("WIN");
    expect(settleSelection(mr, "DRAW", score(2, 1))).toBe("LOSE");
    expect(settleSelection(mr, "DRAW", score(1, 1))).toBe("WIN");
    const ml = { type: "MONEYLINE", lineX100: null };
    expect(settleSelection(ml, "AWAY", score(0, 1))).toBe("WIN");
    expect(settleSelection(ml, "HOME", score(1, 1))).toBe("VOID");
    const dc = { type: "DOUBLE_CHANCE", lineX100: null };
    expect(settleSelection(dc, "1X", score(1, 1))).toBe("WIN");
    expect(settleSelection(dc, "12", score(1, 1))).toBe("LOSE");
    expect(settleSelection(dc, "X2", score(3, 0))).toBe("LOSE");
  });

  it("totais: meia linha, linha inteira e linha de quarto", () => {
    const t = (lineX100: number) => ({ type: "TOTALS", lineX100 });
    expect(settleSelection(t(250), "OVER", score(2, 1))).toBe("WIN");
    expect(settleSelection(t(250), "UNDER", score(2, 1))).toBe("LOSE");
    expect(settleSelection(t(300), "OVER", score(2, 1))).toBe("VOID");
    // Mais de 2,25 com 2 gols: metade em 2 (devolve), metade em 2,5 (perde).
    expect(settleSelection(t(225), "OVER", score(1, 1))).toBe("HALF_LOSE");
    // Mais de 2,75 com 3 gols: metade em 2,5 (ganha), metade em 3 (devolve).
    expect(settleSelection(t(275), "OVER", score(2, 1))).toBe("HALF_WIN");
    expect(settleSelection(t(275), "UNDER", score(2, 1))).toBe("HALF_LOSE");
  });

  it("handicap asiático: linha do mandante, visitante com sinal trocado", () => {
    const ah = (lineX100: number) => ({ type: "ASIAN_HANDICAP", lineX100 });
    // Mandante −0,25 e empate: metade em 0 (devolve), metade em −0,5 (perde).
    expect(settleSelection(ah(-25), "HOME", score(1, 1))).toBe("HALF_LOSE");
    expect(settleSelection(ah(-25), "AWAY", score(1, 1))).toBe("HALF_WIN");
    // Mandante −1 e vitória por 1: devolve.
    expect(settleSelection(ah(-100), "HOME", score(2, 1))).toBe("VOID");
    // Mandante −1,5 e vitória por 2: ganha.
    expect(settleSelection(ah(-150), "HOME", score(3, 1))).toBe("WIN");
  });

  it("ambos marcam e placar exato", () => {
    const b = { type: "BTTS", lineX100: null };
    expect(settleSelection(b, "YES", score(1, 1))).toBe("WIN");
    expect(settleSelection(b, "NO", score(1, 0))).toBe("WIN");
    expect(settleSelection({ type: "CORRECT_SCORE", lineX100: null }, "2-1", score(2, 1))).toBe(
      "WIN",
    );
  });

  it("turfe: vencedor, placê e quem não correu", () => {
    const race: Outcome = { kind: "RACE", order: [4, 2, 7, 1] };
    expect(settleSelection({ type: "RACE_WIN", lineX100: null }, "RUNNER:4", race)).toBe("WIN");
    expect(settleSelection({ type: "RACE_WIN", lineX100: null }, "RUNNER:2", race)).toBe("LOSE");
    const place = { type: "RACE_PLACE", lineX100: 300 };
    expect(settleSelection(place, "RUNNER:7", race)).toBe("WIN");
    expect(settleSelection(place, "RUNNER:1", race)).toBe("LOSE");
    expect(settleSelection(place, "RUNNER:9", race)).toBe("VOID");
  });

  it("mercado sem regra fica pendente", () => {
    expect(settleSelection({ type: "CORNERS_TOTAL", lineX100: 950 }, "OVER", score(1, 0))).toBe(
      null,
    );
  });
});

describe("lineReturnCents", () => {
  it("meia vitória paga metade com a odd e devolve a outra metade", () => {
    // 10,00 a 1,90: metade (5,00) vira 9,50, metade volta 5,00 → 14,50.
    expect(lineReturnCents(1000, [{ oddMilli: 1900, result: "HALF_WIN" }])).toBe(1450);
    expect(lineReturnCents(1000, [{ oddMilli: 1900, result: "HALF_LOSE" }])).toBe(500);
    expect(lineReturnCents(1000, [{ oddMilli: 1900, result: "VOID" }])).toBe(1000);
  });
  it("múltipla com perna devolvida conta odd 1, e arredonda para baixo", () => {
    expect(
      lineReturnCents(1000, [
        { oddMilli: 2000, result: "WIN" },
        { oddMilli: 3000, result: "VOID" },
        { oddMilli: 1333, result: "WIN" },
      ]),
    ).toBe(2666); // 10 × 2 × 1,333 = 26,66
  });
});

describe("settleBet", () => {
  const leg = (oddMilli: number, result: string) => ({
    oddMilli,
    result: result as "WIN" | "LOSE" | "VOID" | "PENDING" | "HALF_WIN" | "HALF_LOSE",
  });

  it("simples ganha, perde e é devolvida", () => {
    const base = { kind: "SINGLE" as const, systemSpec: null, stakeCents: 1000 };
    expect(settleBet({ ...base, legs: [leg(2500, "WIN")] })).toEqual({
      status: "WON",
      returnCents: 2500,
    });
    expect(settleBet({ ...base, legs: [leg(2500, "LOSE")] })).toEqual({
      status: "LOST",
      returnCents: 0,
    });
    expect(settleBet({ ...base, legs: [leg(2500, "VOID")] })).toEqual({
      status: "VOID",
      returnCents: 1000,
    });
    expect(settleBet({ ...base, legs: [leg(2500, "PENDING")] })).toBeNull();
  });

  it("múltipla perde assim que uma perna perde, mesmo com outra pendente", () => {
    expect(
      settleBet({
        kind: "MULTIPLE",
        systemSpec: null,
        stakeCents: 1000,
        legs: [leg(2000, "LOSE"), leg(1500, "PENDING")],
      }),
    ).toEqual({ status: "LOST", returnCents: 0 });
    expect(
      settleBet({
        kind: "MULTIPLE",
        systemSpec: null,
        stakeCents: 1000,
        legs: [leg(2000, "WIN"), leg(1500, "PENDING")],
      }),
    ).toBeNull();
  });

  it("meia derrota sozinha é perda com devolução parcial", () => {
    expect(
      settleBet({
        kind: "SINGLE",
        systemSpec: null,
        stakeCents: 1000,
        legs: [leg(1900, "HALF_LOSE")],
      }),
    ).toEqual({ status: "LOST", returnCents: 500 });
  });

  it("sistema 2/3: soma as linhas que ganharam", () => {
    // 3 linhas de 10,00 (total 30,00). Pernas: 2,00 ganha, 3,00 ganha, 1,50 perde.
    // Só a dupla (2,00 × 3,00) paga: 10 × 6 = 60,00.
    expect(
      settleBet({
        kind: "SYSTEM",
        systemSpec: "2/3",
        stakeCents: 3000,
        legs: [leg(2000, "WIN"), leg(3000, "WIN"), leg(1500, "LOSE")],
      }),
    ).toEqual({ status: "WON", returnCents: 6000 });
    // Sistema espera todas as pernas.
    expect(
      settleBet({
        kind: "SYSTEM",
        systemSpec: "2/3",
        stakeCents: 3000,
        legs: [leg(2000, "LOSE"), leg(3000, "WIN"), leg(1500, "PENDING")],
      }),
    ).toBeNull();
  });
});

describe("settleBet BUILDER", () => {
  const base = {
    kind: "BUILDER" as const,
    systemSpec: null,
    stakeCents: 1000,
    combinedOddMilli: 4370,
  };
  it("paga pela odd combinada, não pelo produto", () => {
    expect(
      settleBet({
        ...base,
        legs: [
          { oddMilli: 2000, result: "WIN" },
          { oddMilli: 1800, result: "WIN" },
        ],
      }),
    ).toEqual({ status: "WON", returnCents: 4370 });
  });
  it("uma perna perdida derruba; pendente espera; anulada devolve", () => {
    expect(
      settleBet({
        ...base,
        legs: [
          { oddMilli: 2000, result: "LOSE" },
          { oddMilli: 1800, result: "PENDING" },
        ],
      }),
    ).toEqual({ status: "LOST", returnCents: 0 });
    expect(
      settleBet({
        ...base,
        legs: [
          { oddMilli: 2000, result: "WIN" },
          { oddMilli: 1800, result: "PENDING" },
        ],
      }),
    ).toBeNull();
    expect(
      settleBet({
        ...base,
        legs: [
          { oddMilli: 2000, result: "WIN" },
          { oddMilli: 1800, result: "VOID" },
        ],
      }),
    ).toEqual({ status: "VOID", returnCents: 1000 });
  });
});
