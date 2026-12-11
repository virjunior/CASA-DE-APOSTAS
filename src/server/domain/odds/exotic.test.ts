import { describe, expect, it } from "vitest";
import { settleSelection } from "@/server/domain/betting/settle";
import { finalOutcome } from "@/server/domain/events/outcome";
import {
  EXOTIC_MARGIN_BPS,
  exoticCode,
  exoticSelection,
  harvilleOrder,
  parseExoticCode,
  settleExotic,
} from "./exotic";
import { raceWinProbabilities } from "./models";

const runners = [1500, 1600, 1450, 1550, 1700, 1400, 1520, 1480].map((rating, i) => ({
  number: i + 1,
  rating,
}));

describe("exata e trifeta", () => {
  it("as exatas somam 1 e as trifetas também (Harville)", () => {
    const win = raceWinProbabilities(runners.map((r) => r.rating));
    let ex = 0;
    let tri = 0;
    for (let a = 0; a < 8; a++)
      for (let b = 0; b < 8; b++) {
        if (a === b) continue;
        ex += harvilleOrder(win, [a, b]);
        for (let c = 0; c < 8; c++) if (c !== a && c !== b) tri += harvilleOrder(win, [a, b, c]);
      }
    expect(ex).toBeCloseTo(1, 9);
    expect(tri).toBeCloseTo(1, 9);
  });

  it("odd com a margem própria, e o favorito na frente paga menos", () => {
    const fav = exoticSelection(runners, "RACE_EXACTA", [5, 2], EXOTIC_MARGIN_BPS)!;
    const zebra = exoticSelection(runners, "RACE_EXACTA", [6, 8], EXOTIC_MARGIN_BPS)!;
    expect(fav.oddMilli).toBeLessThan(zebra.oddMilli);
    expect(fav.code).toBe("EXACTA:5-2");
    expect(fav.label).toBe("5 → 2");
    expect(1000 / fav.oddMilli).toBeGreaterThanOrEqual(fav.probability * 1.2 - 1e-9);
  });

  it("recusa repetido, quem não corre e tamanho errado", () => {
    expect(exoticSelection(runners, "RACE_EXACTA", [1, 1], 2000)).toBeNull();
    expect(exoticSelection(runners, "RACE_TRIFECTA", [1, 2], 2000)).toBeNull();
    expect(exoticSelection(runners, "RACE_EXACTA", [1, 99], 2000)).toBeNull();
    const scratched = runners.map((r) => (r.number === 3 ? { ...r, scratched: true } : r));
    expect(exoticSelection(scratched, "RACE_TRIFECTA", [3, 1, 2], 2000)).toBeNull();
    expect(parseExoticCode("TRIFECTA:1-2")).toBeNull();
    expect(parseExoticCode(exoticCode("RACE_TRIFECTA", [4, 1, 7]))).toEqual({
      type: "RACE_TRIFECTA",
      numbers: [4, 1, 7],
    });
  });

  it("liquida pela ordem exata de chegada", () => {
    expect(settleExotic("EXACTA:3-1", [3, 1, 2])).toBe("WIN");
    expect(settleExotic("EXACTA:1-3", [3, 1, 2])).toBe("LOSE");
    expect(settleExotic("TRIFECTA:3-1-2", [3, 1, 2, 4])).toBe("WIN");
    expect(settleExotic("TRIFECTA:3-2-1", [3, 1, 2, 4])).toBe("LOSE");
    expect(settleExotic("TRIFECTA:3-1-9", [3, 1, 2])).toBe("VOID");
  });

  it("páreo simulado: a exata e a trifeta certas ganham, as outras perdem", () => {
    const o = finalOutcome({ sportSlug: "turfe", simSeed: 4242, runners });
    if (o.kind !== "RACE") throw new Error("esperava páreo");
    const [a, b, c] = o.order;
    const m = (type: "RACE_EXACTA" | "RACE_TRIFECTA") => ({ type, lineX100: null });
    expect(settleSelection(m("RACE_EXACTA"), `EXACTA:${a}-${b}`, o)).toBe("WIN");
    expect(settleSelection(m("RACE_EXACTA"), `EXACTA:${b}-${a}`, o)).toBe("LOSE");
    expect(settleSelection(m("RACE_TRIFECTA"), `TRIFECTA:${a}-${b}-${c}`, o)).toBe("WIN");
    expect(settleSelection(m("RACE_TRIFECTA"), `TRIFECTA:${a}-${c}-${b}`, o)).toBe("LOSE");
  });
});
