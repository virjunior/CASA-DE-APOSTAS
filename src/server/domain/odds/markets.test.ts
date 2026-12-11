import { describe, expect, it } from "vitest";
import { overroundBps } from "./margin";
import {
  basketballMarkets,
  footballMatchMarkets,
  moneylineMarket,
  raceMarkets,
  tennisMarkets,
  type MarketSpec,
} from "./markets";

const home = { name: "Atlético Serra Alta", rating: 1700 };
const away = { name: "União Vale Dourado", rating: 1550 };

const byType = (ms: MarketSpec[], type: string, line?: number) =>
  ms.find((m) => m.type === type && (line === undefined || m.lineX100 === line))!;

/** Mercados de resultado exclusivo: margem efetiva entre a pedida e +4 p.p. */
function expectMargin(m: MarketSpec, marginBps: number) {
  const o = overroundBps(m.selections.map((s) => s.oddMilli));
  expect(o).toBeGreaterThanOrEqual(marginBps);
  expect(o).toBeLessThan(marginBps + 400);
}

describe("futebol", () => {
  const ms = footballMatchMarkets(home, away, 600);

  it("gera 1X2, dupla chance, mais/menos 1,5/2,5/3,5 e ambos marcam", () => {
    expect(ms.map((m) => `${m.type}${m.lineX100 ?? ""}`)).toEqual([
      "MATCH_RESULT",
      "DOUBLE_CHANCE",
      "TOTALS150",
      "TOTALS250",
      "TOTALS350",
      "BTTS",
    ]);
  });

  it("rótulos em português, com nome dos times", () => {
    expect(byType(ms, "MATCH_RESULT").selections.map((s) => s.label)).toEqual([
      "Atlético Serra Alta",
      "Empate",
      "União Vale Dourado",
    ]);
    expect(byType(ms, "TOTALS", 250).selections.map((s) => s.label)).toEqual([
      "Mais de 2,5",
      "Menos de 2,5",
    ]);
  });

  it("margem certa nos mercados exclusivos e favorito com odd menor", () => {
    for (const m of ms.filter((m) => m.type !== "DOUBLE_CHANCE")) expectMargin(m, 600);
    const [h, , a] = byType(ms, "MATCH_RESULT").selections;
    expect(h!.oddMilli).toBeLessThan(a!.oddMilli);
  });

  it("dupla chance tem odd menor que o resultado simples correspondente", () => {
    const mr = byType(ms, "MATCH_RESULT").selections;
    const dc = byType(ms, "DOUBLE_CHANCE").selections;
    expect(dc.find((s) => s.code === "1X")!.oddMilli).toBeLessThan(mr[0]!.oddMilli);
  });
});

describe("outros esportes", () => {
  it("moneyline de 2 vias", () => {
    const m = moneylineMarket(home, away, 0.7, 600);
    expect(m.type).toBe("MONEYLINE");
    expect(m.selections.map((s) => s.code)).toEqual(["HOME", "AWAY"]);
    expectMargin(m, 600);
  });

  it("basquete: vencedor + total de pontos com linha de meio ponto", () => {
    const ms = basketballMarkets(home, away, 600);
    const total = byType(ms, "TOTALS");
    expect(total.lineX100! % 100).toBe(50);
    expect(total.lineX100!).toBeGreaterThan(14000);
    ms.forEach((m) => expectMargin(m, 600));
  });

  it("tênis: vencedor + mais/menos 2,5 sets", () => {
    const ms = tennisMarkets(home, away, 600);
    expect(byType(ms, "TOTALS", 250).selections.map((s) => s.label)).toEqual([
      "Mais de 2,5 sets",
      "Menos de 2,5 sets",
    ]);
    ms.forEach((m) => expectMargin(m, 600));
  });
});

describe("páreo", () => {
  const runners = [1620, 1580, 1550, 1500, 1500, 1480, 1450, 1400].map((rating, i) => ({
    number: i + 1,
    name: `Cavalo ${i + 1}`,
    rating,
  }));
  const [win, place] = raceMarkets(runners, 1500);

  it("vencedor com a margem de turfe", () => {
    expect(win!.type).toBe("RACE_WIN");
    expect(win!.selections[0]!.code).toBe("RUNNER:1");
    expectMargin(win!, 1500);
  });

  it("placê paga os 3 primeiros com 8+ corredores; odd de placê < odd de vencedor", () => {
    expect(place!.type).toBe("RACE_PLACE");
    expect(place!.lineX100).toBe(300);
    place!.selections.forEach((s, i) =>
      expect(s.oddMilli).toBeLessThan(win!.selections[i]!.oddMilli),
    );
  });

  it("até 7 corredores, placê paga os 2 primeiros", () => {
    expect(raceMarkets(runners.slice(0, 7), 1500)[1]!.lineX100).toBe(200);
  });
});
