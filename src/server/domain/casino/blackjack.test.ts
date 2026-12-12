import { describe, expect, it } from "vitest";
import {
  act,
  cardName,
  cardValue,
  deal,
  extraStake,
  handTotal,
  legalActions,
  settle,
  totalStake,
  viewOf,
  type BjAction,
  type BjState,
  type Card,
  type Draw,
} from "./blackjack";
import { blackjackCard } from "./draws";

// Cartas por nome (naipe de espadas, que não importa para a conta).
const A = 0;
const C = (v: number): Card => v - 1; // 2..10
const K = 12;
const Q = 11;

/** Baralho fixo: devolve as cartas na ordem do índice. */
const deck =
  (...cards: Card[]): Draw =>
  (i) => {
    const c = cards[i];
    if (c === undefined) throw new Error(`carta ${i} não preparada`);
    return c;
  };

describe("contagem da mão", () => {
  it("ás vale 11 ou 1, figuras valem 10", () => {
    expect(cardValue(A)).toBe(11);
    expect(cardValue(K)).toBe(10);
    expect(handTotal([A, C(6)])).toEqual({ total: 17, soft: true });
    expect(handTotal([A, C(6), C(9)])).toEqual({ total: 16, soft: false });
    expect(handTotal([A, A, C(9)])).toEqual({ total: 21, soft: true });
    expect(handTotal([K, Q, C(2)])).toEqual({ total: 22, soft: false });
  });

  it("nomes das cartas em português", () => {
    expect(cardName(0)).toBe("Ás de espadas");
    expect(cardName(13 + 12)).toBe("Rei de copas");
  });
});

describe("rodada", () => {
  // Ordem: jogador, banca, jogador, banca fechada, depois o que for pedido.
  it("blackjack do jogador paga 3 para 2 e encerra na hora", () => {
    const s = deal(1000, deck(A, C(9), K, C(7)));
    expect(s.done).toBe(true);
    expect(settle(s)).toEqual({ payoutCents: 2500, results: ["blackjack"] });
  });

  it("blackjack dos dois é empate; só da banca, perde", () => {
    expect(settle(deal(1000, deck(A, A, K, Q))).payoutCents).toBe(1000);
    const s = deal(1000, deck(C(9), A, C(9), K));
    expect(s.done).toBe(true);
    expect(settle(s)).toEqual({ payoutCents: 0, results: ["lose"] });
  });

  it("pedir até estourar perde sem a banca comprar", () => {
    let s = deal(1000, deck(K, C(6), C(6), C(10), C(9), C(5)));
    s = act(s, "hit", deck(K, C(6), C(6), C(10), C(9), C(5)));
    expect(s.done).toBe(true);
    expect(s.dealer).toHaveLength(2);
    expect(settle(s).results).toEqual(["bust"]);
  });

  it("a banca compra até 17 e para no 17 com ás", () => {
    const d = deck(K, C(6), C(8), A, C(5));
    let s = deal(1000, d);
    s = act(s, "stand", d);
    // banca: 6 + ás = 17 com ás: para.
    expect(s.dealer).toEqual([C(6), A]);
    expect(settle(s).results).toEqual(["win"]);
  });

  it("banca estoura: quem não estourou ganha", () => {
    const d = deck(K, C(6), C(2), K, K);
    let s = deal(1000, d);
    s = act(s, "stand", d);
    expect(handTotal(s.dealer).total).toBe(26);
    expect(settle(s).payoutCents).toBe(2000);
  });

  it("dobrar põe a aposta de novo, dá uma carta e encerra a mão", () => {
    const d = deck(C(6), C(6), C(5), K, K, C(2));
    let s = deal(1000, d);
    expect(extraStake(s, "double")).toBe(1000);
    s = act(s, "double", d);
    expect(s.hands[0]!.cards).toEqual([C(6), C(5), K]);
    expect(totalStake(s)).toBe(2000);
    // banca 16 compra o 2: 18; jogador 21 ganha 2× de 2.000.
    expect(settle(s)).toEqual({ payoutCents: 4000, results: ["win"] });
  });

  it("dividir faz duas mãos com a mesma aposta, jogadas uma depois da outra", () => {
    const d = deck(C(8), C(10), C(8), C(9), C(3), K, C(2));
    let s = deal(1000, d);
    expect(legalActions(s)).toContain("split");
    s = act(s, "split", d);
    expect(s.hands.map((h) => h.cards)).toEqual([
      [C(8), C(3)],
      [C(8), K],
    ]);
    expect(totalStake(s)).toBe(2000);
    expect(legalActions(s)).not.toContain("split");
    s = act(s, "double", d); // 11 + 2 = 13, encerra a 1ª
    expect(s.active).toBe(1);
    s = act(s, "stand", d); // 18
    expect(s.done).toBe(true);
    // banca 19: perde as duas.
    expect(settle(s)).toEqual({ payoutCents: 0, results: ["lose", "lose"] });
    expect(totalStake(s)).toBe(3000);
  });

  it("ases divididos recebem uma carta cada, e 21 não é blackjack", () => {
    const d = deck(A, C(9), A, C(8), K, C(5));
    let s = deal(1000, d);
    s = act(s, "split", d);
    expect(s.done).toBe(true);
    // A+K = 21 (vitória simples, 2×), A+5 = 16 perde para 17.
    expect(settle(s)).toEqual({ payoutCents: 2000, results: ["win", "lose"] });
  });

  it("figuras diferentes de mesmo valor podem ser divididas; ação ilegal dá erro", () => {
    const s = deal(1000, deck(K, C(9), Q, C(7)));
    expect(legalActions(s)).toEqual(["hit", "stand", "double", "split"]);
    const done = deal(1000, deck(A, C(9), K, C(7)));
    expect(() => act(done, "hit", deck())).toThrow(/ilegal/);
  });

  it("a visão esconde a carta fechada da banca até o fim", () => {
    const d = deck(K, C(6), C(8), C(9), C(4));
    const s = deal(1000, d);
    expect(viewOf(s).dealer).toEqual([C(6), null]);
    expect(viewOf(s).dealerTotal).toBe(6);
    const end = act(s, "stand", d);
    expect(viewOf(end).dealer).toEqual([C(6), C(9), C(4)]);
    expect(viewOf(end).payoutCents).toBe(0);
  });

  it("a carta do sorteio verificável é estável e cai em 0..51", () => {
    const a = blackjackCard("srv", "cli", 3, 10);
    expect(blackjackCard("srv", "cli", 3, 10)).toBe(a);
    for (let i = 0; i < 40; i++) {
      const c = blackjackCard("srv", "cli", 7, i);
      expect(c).toBeGreaterThanOrEqual(0);
      expect(c).toBeLessThan(52);
    }
  });
});

/** Estratégia básica (baralho infinito, banca para no 17 com ás, dobra depois de dividir). */
function basic(s: BjState): BjAction {
  const legal = legalActions(s);
  const hand = s.hands[s.active]!;
  const up = cardValue(s.dealer[0]!); // 2..11
  const { total, soft } = handTotal(hand.cards);
  const can = (a: BjAction) => legal.includes(a);
  const dbl = (alt: BjAction): BjAction => (can("double") ? "double" : alt);

  if (can("split")) {
    const v = cardValue(hand.cards[0]!);
    const yes =
      v === 11 ||
      v === 8 ||
      (v === 9 && up !== 7 && up < 10) ||
      (v === 7 && up <= 7) ||
      (v === 6 && up <= 6) ||
      (v === 4 && (up === 5 || up === 6)) ||
      ((v === 2 || v === 3) && up <= 7);
    if (yes) return "split";
  }
  if (soft) {
    if (total >= 19) return "stand";
    if (total === 18) return up >= 3 && up <= 6 ? dbl("stand") : up <= 8 ? "stand" : "hit";
    if (total === 17) return up >= 3 && up <= 6 ? dbl("hit") : "hit";
    if (total >= 15) return up >= 4 && up <= 6 ? dbl("hit") : "hit";
    return up >= 5 && up <= 6 ? dbl("hit") : "hit";
  }
  if (total >= 17) return "stand";
  if (total >= 13) return up <= 6 ? "stand" : "hit";
  if (total === 12) return up >= 4 && up <= 6 ? "stand" : "hit";
  if (total === 11) return up <= 10 ? dbl("hit") : "hit";
  if (total === 10) return up <= 9 ? dbl("hit") : "hit";
  if (total === 9) return up >= 3 && up <= 6 ? dbl("hit") : "hit";
  return "hit";
}

/** Gerador rápido e determinístico (mulberry32) só para a simulação; o jogo usa o HMAC. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("RTP", () => {
  it("com a estratégia básica, o retorno fica perto de 99,5%", () => {
    const rnd = mulberry32(20261212);
    const HANDS = 400_000;
    let staked = 0;
    let paid = 0;
    for (let n = 0; n < HANDS; n++) {
      const cards: Card[] = [];
      const draw: Draw = (i) => {
        while (cards.length <= i) cards.push(Math.floor(rnd() * 52));
        return cards[i]!;
      };
      let s = deal(100, draw);
      while (!s.done) s = act(s, basic(s), draw);
      staked += totalStake(s);
      paid += settle(s).payoutCents;
    }
    // O retorno é sobre o total apostado (dobras e divisões incluídas). Desvio do jogo ≈ 1,15 por mão:
    // com 400 mil mãos, o erro-padrão é ~0,18 pp; a faixa abaixo é de ~4 erros-padrão.
    const rtp = paid / staked;
    expect(rtp).toBeGreaterThan(0.986);
    expect(rtp).toBeLessThan(1.002);
  });
});
