import { describe, expect, it } from "vitest";
import { marketTitle } from "./markets";

describe("marketTitle", () => {
  it("sem linha mostra só o nome", () => {
    expect(marketTitle("MATCH_RESULT", null)).toBe("Resultado final");
  });
  it("total mostra a linha sem sinal", () => {
    expect(marketTitle("TOTALS", 250)).toBe("Total (2,5)");
  });
  it("handicap mostra o sinal", () => {
    expect(marketTitle("HANDICAP", -550)).toBe("Handicap (−5,5)");
    expect(marketTitle("ASIAN_HANDICAP", 25)).toBe("Handicap asiático (+0,25)");
  });
  it("placê diz quantas colocações pagam", () => {
    expect(marketTitle("RACE_PLACE", 300)).toBe("Placê (3 primeiros)");
  });
});
