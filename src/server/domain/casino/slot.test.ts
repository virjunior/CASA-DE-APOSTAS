import { describe, expect, it } from "vitest";
import { MAX_RETURN_CENTS } from "@/server/domain/betting/slip";
import { slotStops } from "./draws";
import {
  SLOT_RTP_BPS,
  SLOT_STOPS,
  SLOT_STRIP,
  SLOT_SYMBOLS,
  slotLine,
  slotLineText,
  slotOutcome,
  slotPayoutCents,
  symbolAt,
} from "./slot";

describe("caça-níquel: fita e tabela", () => {
  it("a fita tem 32 posições com 13/8/5/3/2/1 de cada símbolo", () => {
    expect(SLOT_STOPS).toBe(32);
    const count = (s: string) => SLOT_STRIP.filter((x) => x === s).length;
    expect(SLOT_SYMBOLS.map(count)).toEqual([13, 8, 5, 3, 2, 1]);
  });

  it("o retorno exato, contando as 32³ combinações, é 31.998 / 32.768 (97,65%)", () => {
    let paid = 0;
    let hits = 0;
    for (let a = 0; a < SLOT_STOPS; a++)
      for (let b = 0; b < SLOT_STOPS; b++)
        for (let c = 0; c < SLOT_STOPS; c++) {
          const p = slotPayoutCents(1, slotOutcome([a, b, c]).line);
          paid += p;
          if (p) hits++;
        }
    expect(paid).toBe(31_998);
    expect(Math.round((paid / SLOT_STOPS ** 3) * 10_000)).toBe(SLOT_RTP_BPS);
    expect(hits).toBe(8_704); // 26,6% das rodadas pagam algo
  });

  it("paga três iguais, os dois primeiros iguais, e nada fora disso", () => {
    expect(slotLine(["bolt", "bolt", "bolt"])).toEqual({
      symbol: "bolt",
      count: 3,
      multiplier: 1000,
    });
    expect(slotLine(["gem", "gem", "cherry"])).toEqual({ symbol: "gem", count: 2, multiplier: 5 });
    expect(slotLine(["cherry", "gem", "gem"])).toBeNull(); // só conta da esquerda
    expect(slotLine(["cherry", "gem", "cherry"])).toBeNull();
  });

  it("respeita o teto de 1.000.000 de créditos", () => {
    const line = slotLine(["bolt", "bolt", "bolt"]);
    expect(slotPayoutCents(1_000_000, line)).toBe(MAX_RETURN_CENTS);
    expect(slotPayoutCents(500, line)).toBe(500_000);
  });

  it("a posição dá a volta na fita (vizinhos de cima e de baixo)", () => {
    expect(symbolAt(-1)).toBe(SLOT_STRIP[31]);
    expect(symbolAt(32)).toBe(SLOT_STRIP[0]);
  });

  it("descreve a linha com o gênero certo", () => {
    expect(slotLineText(slotLine(["cherry", "cherry", "bell"]))).toBe("Duas cerejas no começo");
    expect(slotLineText(slotLine(["bell", "bell", "cherry"]))).toBe("Dois sinos no começo");
    expect(slotLineText(slotLine(["star", "star", "star"]))).toBe("Três estrelas");
    expect(slotLineText(null)).toBe("Nenhuma combinação");
  });
});

describe("caça-níquel: sorteio", () => {
  it("três paradas de 0 a 31, sempre iguais para as mesmas sementes", () => {
    for (let nonce = 0; nonce < 200; nonce++) {
      const s = slotStops("srv", "cli", nonce);
      expect(s).toHaveLength(3);
      expect(s.every((x) => Number.isInteger(x) && x >= 0 && x < SLOT_STOPS)).toBe(true);
      expect(slotStops("srv", "cli", nonce)).toEqual(s);
    }
  });

  it("o retorno sorteado de 200 mil rodadas fica perto do teórico", () => {
    let paid = 0;
    const rounds = 200_000;
    for (let n = 0; n < rounds; n++)
      paid += slotPayoutCents(1, slotOutcome(slotStops("srv", "cli", n)).line);
    // Desvio-padrão do retorno por rodada ~6,7: em 200 mil rodadas, ~1,5 ponto. Folga de 5 pontos.
    expect(Math.abs(paid / rounds - SLOT_RTP_BPS / 10_000)).toBeLessThan(0.05);
  });
});
