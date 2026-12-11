import { describe, expect, it } from "vitest";
import { formatCredits, formatLine, formatOdd, oddTrend } from "./format";

describe("formatOdd (milésimos → texto pt-BR)", () => {
  it("usa vírgula e 2 casas", () => {
    expect(formatOdd(2150)).toBe("2,15");
    expect(formatOdd(1000)).toBe("1,00");
    expect(formatOdd(12500)).toBe("12,50");
  });
  it("mostra a 3ª casa só quando ela existe", () => {
    expect(formatOdd(1909)).toBe("1,909");
  });
  it("separa milhar em odds enormes", () => {
    expect(formatOdd(1_250_000)).toBe("1.250,00");
  });
});

describe("formatCredits (centavos → créditos)", () => {
  it("formata com milhar e 2 casas", () => {
    expect(formatCredits(100_000)).toBe("1.000,00");
    expect(formatCredits(5)).toBe("0,05");
    expect(formatCredits(0)).toBe("0,00");
  });
  it("mantém o sinal", () => {
    expect(formatCredits(-2550)).toBe("−25,50");
  });
});

describe("oddTrend", () => {
  it("compara com a odd anterior", () => {
    expect(oddTrend(2150, 2100)).toBe("up");
    expect(oddTrend(2050, 2100)).toBe("down");
    expect(oddTrend(2100, 2100)).toBe("same");
    expect(oddTrend(2100, undefined)).toBe("same");
  });
});

describe("formatLine (linha ×100 → texto)", () => {
  it("meio ponto, quarto de linha, inteiros e negativos", () => {
    expect(formatLine(250)).toBe("2,5");
    expect(formatLine(16850)).toBe("168,5");
    expect(formatLine(-25)).toBe("−0,25");
    expect(formatLine(100)).toBe("1");
    expect(formatLine(0)).toBe("0");
  });
});
