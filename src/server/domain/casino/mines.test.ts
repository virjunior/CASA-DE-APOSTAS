import { describe, expect, it } from "vitest";
import { MAX_RETURN_CENTS } from "@/server/domain/betting/slip";
import {
  cashOutMines,
  MINES_CELLS,
  minesPayout,
  minesPayoutCents,
  minesView,
  minesX100,
  newMines,
  reveal,
} from "./mines";
import { placeMines } from "./draws";

const start = (mines: number[], stakeCents = 1000) =>
  newMines({ stakeCents, mineCount: mines.length, mines, edgeBps: 100 });

describe("mines: sorteio das minas", () => {
  it("põe o número pedido de minas, em casas diferentes, sempre igual para as mesmas sementes", () => {
    for (let count = 1; count <= 24; count++) {
      const m = placeMines("srv", "cli", count, count);
      expect(new Set(m).size).toBe(count);
      expect(m.every((c) => c >= 0 && c < MINES_CELLS)).toBe(true);
      expect(placeMines("srv", "cli", count, count)).toEqual(m);
    }
  });

  it("cada casa tem a mesma chance de ter mina (3 minas, 50 mil rodadas)", () => {
    const hits = new Array<number>(MINES_CELLS).fill(0);
    const rounds = 50_000;
    for (let n = 0; n < rounds; n++) for (const c of placeMines("u-srv", "u-cli", n, 3)) hits[c]!++;
    const expected = (rounds * 3) / MINES_CELLS; // 6.000
    for (const h of hits) expect(Math.abs(h - expected) / expected).toBeLessThan(0.06);
  });
});

describe("mines: prêmio", () => {
  it("é o inverso da chance de sobreviver, menos 1%", () => {
    expect(minesX100(1, 1)).toBe(103); // 0,99 × 25/24 = 1,03125
    expect(minesX100(24, 1)).toBe(2475); // 0,99 × 25
    expect(minesX100(3, 2)).toBe(128); // 0,99 × (25·24)/(22·21) = 1,2857
    expect(minesPayoutCents(1000, 3, 2)).toBe(1285);
  });

  it("RTP exato de 99% para qualquer número de casas (conta fechada)", () => {
    for (const mines of [1, 3, 5, 12, 24])
      for (let k = 1; k <= MINES_CELLS - mines; k++) {
        // chance de sobreviver a k casas = C(25 − m, k) / C(25, k)
        let p = 1;
        for (let i = 0; i < k; i++) p *= (MINES_CELLS - mines - i) / (MINES_CELLS - i);
        const stake = 1_000_000;
        const pay = minesPayoutCents(stake, mines, k);
        if (pay === MAX_RETURN_CENTS) continue; // o teto corta o prêmio
        expect((p * pay) / stake).toBeCloseTo(0.99, 5);
      }
  });

  it("respeita o teto de 1.000.000 de créditos", () => {
    expect(minesPayoutCents(1_000_000, 12, 13)).toBe(MAX_RETURN_CENTS);
  });
});

describe("mines: rodada", () => {
  it("abrir casa sem mina sobe o prêmio; mina acaba sem prêmio", () => {
    let s = start([0, 1, 2]);
    s = reveal(s, 10);
    expect(s.status).toBe("playing");
    expect(minesView(s).x100).toBe(minesX100(3, 1));
    s = reveal(s, 1);
    expect(s.status).toBe("boom");
    expect(s.hit).toBe(1);
    expect(minesPayout(s)).toBe(0);
  });

  it("sair paga o prêmio das casas abertas; sem casa aberta não sai", () => {
    const s0 = start([0, 1, 2]);
    expect(cashOutMines(s0)).toBe(s0);
    const s = cashOutMines(reveal(reveal(s0, 5), 6));
    expect(s.status).toBe("cashed");
    expect(minesPayout(s)).toBe(minesPayoutCents(1000, 3, 2));
  });

  it("abrir a mesma casa duas vezes não conta", () => {
    const s = reveal(start([0]), 4);
    expect(reveal(s, 4)).toBe(s);
  });

  it("sai sozinho ao abrir a última casa livre", () => {
    let s = start(Array.from({ length: 24 }, (_, i) => i));
    s = reveal(s, 24);
    expect(s.status).toBe("cashed");
    expect(minesPayout(s)).toBe(24_750);
  });

  it("a tela não vê as minas enquanto joga", () => {
    const s = reveal(start([0, 1]), 9);
    expect(minesView(s).mines).toBeNull();
    expect(minesView(cashOutMines(s)).mines).toEqual([0, 1]);
  });
});
