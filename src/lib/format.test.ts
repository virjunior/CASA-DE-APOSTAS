import { describe, expect, it } from "vitest";
import {
  dayKey,
  formatCredits,
  formatDayShort,
  formatKickoff,
  formatLine,
  formatOdd,
  oddTrend,
  parseCredits,
} from "./format";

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

describe("datas no fuso de Brasília", () => {
  // 11/12/2026 21:00 em Brasília = 12/12 00:00 UTC
  const now = new Date("2026-12-12T00:00:00Z");
  it("dayKey usa o fuso de Brasília, não o UTC", () => {
    expect(dayKey(now)).toBe("2026-12-11");
  });
  it("formatKickoff diz hoje, amanhã ou o dia da semana", () => {
    expect(formatKickoff(new Date("2026-12-12T01:30:00Z"), now)).toBe("Hoje 22:30");
    expect(formatKickoff(new Date("2026-12-12T22:00:00Z"), now)).toBe("Amanhã 19:00");
    expect(formatKickoff(new Date("2026-12-14T23:00:00Z"), now)).toMatch(/^seg\.?,? 14\/12 20:00$/);
  });
  it("formatDayShort cabe na coluna: hoje, amanhã ou dd/mm", () => {
    expect(formatDayShort(new Date("2026-12-12T01:30:00Z"), now)).toBe("Hoje");
    expect(formatDayShort(new Date("2026-12-12T22:00:00Z"), now)).toBe("Amanhã");
    expect(formatDayShort(new Date("2026-12-14T23:00:00Z"), now)).toBe("14/12");
  });
});

describe("parseCredits", () => {
  it("lê inteiros, vírgula decimal e milhar com ponto", () => {
    expect(parseCredits("10")).toBe(1000);
    expect(parseCredits("10,5")).toBe(1050);
    expect(parseCredits("10,05")).toBe(1005);
    expect(parseCredits("1.234,56")).toBe(123456);
    expect(parseCredits(" 7, ")).toBe(700);
  });
  it("recusa o que não é valor", () => {
    expect(parseCredits("")).toBeNull();
    expect(parseCredits("abc")).toBeNull();
    expect(parseCredits("10,555")).toBeNull();
    expect(parseCredits("-5")).toBeNull();
    expect(parseCredits("1.2")).toBeNull();
  });
});
