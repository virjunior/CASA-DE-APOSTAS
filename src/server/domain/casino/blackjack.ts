/**
 * Blackjack (fase 16c), regra da mesa:
 *
 * - Baralho infinito: cada carta sai do sorteio verificável, independente das outras (índice 0, 1, 2…).
 *   A ordem é fixa: jogador, banca (aberta), jogador, banca (fechada); depois, na ordem em que são pedidas.
 * - Blackjack paga 3 para 2; a banca confere o blackjack dela antes de o jogador agir (se tiver, a rodada acaba).
 * - A banca para em todo 17, inclusive o 17 com ás valendo 11.
 * - Dobrar com as duas primeiras cartas (também depois de dividir): recebe uma carta só.
 * - Dividir uma vez, par de mesmo valor (10, J, Q e K valem o mesmo). Ases divididos recebem uma carta cada,
 *   e 21 com duas cartas depois de dividir é 21 comum, não blackjack.
 * - Sem seguro e sem desistência.
 *
 * Funções puras: a carta vem de `draw(índice)`, então o mesmo estado e as mesmas sementes dão o mesmo jogo.
 */
import { fairFloats, fairInt } from "./fair";

/** Carta de 0 a 51: `rank = c % 13` (0 = ás, 9 = 10, 10–12 = J, Q, K), `suit = c / 13`. */
export type Card = number;
export type Draw = (index: number) => Card;

export type BjHand = {
  cards: Card[];
  stakeCents: number;
  doubled: boolean;
  done: boolean;
};

export type BjState = {
  hands: BjHand[];
  /** Mão em jogo (depois de dividir, 0 e depois 1). */
  active: number;
  dealer: Card[];
  /** Próximo índice de carta a sortear. */
  cursor: number;
  split: boolean;
  /** Ações já feitas: o cliente manda junto e a repetição de um clique vira no-op. */
  steps: number;
  done: boolean;
};

export type BjAction = "hit" | "stand" | "double" | "split";
export type BjHandResult = "blackjack" | "win" | "push" | "lose" | "bust";

/** Retorno sobre o total apostado com a estratégia básica: 99,53% medido em 4 milhões de mãos (12/12/2026). */
export const BLACKJACK_RTP_BPS = 9950;

const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
const SUITS = ["♠", "♥", "♦", "♣"] as const;
const SUIT_NAMES = ["espadas", "copas", "ouros", "paus"] as const;
const RANK_NAMES = [
  "Ás",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "Valete",
  "Dama",
  "Rei",
] as const;

export const rank = (c: Card) => c % 13;
export const suit = (c: Card) => Math.floor(c / 13);
export const rankText = (c: Card) => RANKS[rank(c)]!;
export const suitSymbol = (c: Card) => SUITS[suit(c)]!;
/** Copas e ouros. */
export const isRed = (c: Card) => suit(c) === 1 || suit(c) === 2;
export const cardName = (c: Card) => `${RANK_NAMES[rank(c)]} de ${SUIT_NAMES[suit(c)]}`;

/** Valor de face: ás 11 (a soma rebaixa para 1 quando precisa), figuras 10. */
export function cardValue(c: Card): number {
  const r = rank(c);
  if (r === 0) return 11;
  return r >= 9 ? 10 : r + 1;
}

/** Soma da mão; `soft` quando ainda há um ás valendo 11. */
export function handTotal(cards: readonly Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardValue(c);
    if (rank(c) === 0) aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

export const isBlackjack = (cards: readonly Card[]) =>
  cards.length === 2 && handTotal(cards).total === 21;

/** Carta `index` da rodada `nonce`: um número do HMAC por carta, de 52. */
export function blackjackCard(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  index: number,
): Card {
  return fairInt(fairFloats(serverSeed, clientSeed, nonce, index + 1)[index]!, 52);
}

export function fairDraw(serverSeed: string, clientSeed: string, nonce: number): Draw {
  return (i) => blackjackCard(serverSeed, clientSeed, nonce, i);
}

const clone = (s: BjState): BjState => ({
  ...s,
  hands: s.hands.map((h) => ({ ...h, cards: [...h.cards] })),
  dealer: [...s.dealer],
});

/** Dá as cartas. Se o jogador ou a banca já têm blackjack, a rodada sai pronta. */
export function deal(stakeCents: number, draw: Draw): BjState {
  const s: BjState = {
    hands: [{ cards: [draw(0), draw(2)], stakeCents, doubled: false, done: false }],
    active: 0,
    dealer: [draw(1), draw(3)],
    cursor: 4,
    split: false,
    steps: 0,
    done: false,
  };
  if (isBlackjack(s.dealer) || isBlackjack(s.hands[0]!.cards)) {
    s.hands[0]!.done = true;
    s.done = true;
  }
  return s;
}

function splitAces(s: BjState) {
  return s.split && rank(s.hands[0]!.cards[0]!) === 0;
}

export function legalActions(s: BjState): BjAction[] {
  if (s.done) return [];
  const hand = s.hands[s.active]!;
  if (hand.done) return [];
  const out: BjAction[] = ["hit", "stand"];
  if (hand.cards.length === 2) {
    out.push("double");
    if (!s.split && cardValue(hand.cards[0]!) === cardValue(hand.cards[1]!)) out.push("split");
  }
  return out;
}

/** Quanto a ação põe a mais na mesa (dobrar e dividir repetem a aposta da mão). */
export function extraStake(s: BjState, action: BjAction): number {
  return action === "double" || action === "split" ? s.hands[s.active]!.stakeCents : 0;
}

/** Aplica a ação do jogador; quando todas as mãos acabam, a banca joga. Ação ilegal: erro. */
export function act(state: BjState, action: BjAction, draw: Draw): BjState {
  if (!legalActions(state).includes(action)) throw new Error(`ação ilegal: ${action}`);
  const s = clone(state);
  const take = () => draw(s.cursor++);
  const hand = s.hands[s.active]!;
  switch (action) {
    case "hit":
      hand.cards.push(take());
      if (handTotal(hand.cards).total >= 21) hand.done = true;
      break;
    case "stand":
      hand.done = true;
      break;
    case "double":
      hand.stakeCents *= 2;
      hand.doubled = true;
      hand.cards.push(take());
      hand.done = true;
      break;
    case "split": {
      const [a, b] = hand.cards as [Card, Card];
      s.split = true;
      s.hands = [
        { cards: [a, take()], stakeCents: hand.stakeCents, doubled: false, done: false },
        { cards: [b, take()], stakeCents: hand.stakeCents, doubled: false, done: false },
      ];
      for (const h of s.hands) {
        if (splitAces(s) || handTotal(h.cards).total === 21) h.done = true;
      }
      break;
    }
  }
  s.steps++;
  while (s.active < s.hands.length - 1 && s.hands[s.active]!.done) s.active++;
  if (s.hands.every((h) => h.done)) finish(s, take);
  return s;
}

/** A banca vira a carta e compra até 17 (para no 17 com ás também), se alguma mão do jogador ainda vale. */
function finish(s: BjState, take: () => Card) {
  if (s.hands.some((h) => handTotal(h.cards).total <= 21)) {
    while (handTotal(s.dealer).total < 17) s.dealer.push(take());
  }
  s.done = true;
}

export function handResult(s: BjState, i: number): BjHandResult {
  const hand = s.hands[i]!;
  const player = handTotal(hand.cards).total;
  const dealer = handTotal(s.dealer).total;
  const natural = !s.split && isBlackjack(hand.cards);
  const dealerNatural = isBlackjack(s.dealer);
  if (natural) return dealerNatural ? "push" : "blackjack";
  if (dealerNatural) return "lose";
  if (player > 21) return "bust";
  if (dealer > 21 || player > dealer) return "win";
  return player === dealer ? "push" : "lose";
}

/** Prêmio total da rodada (com a aposta incluída): blackjack 2,5×, vitória 2×, empate devolve. */
export function settle(s: BjState): { payoutCents: number; results: BjHandResult[] } {
  if (!s.done) throw new Error("rodada em andamento");
  const results = s.hands.map((_, i) => handResult(s, i));
  const payoutCents = results.reduce((sum, r, i) => {
    const stake = s.hands[i]!.stakeCents;
    if (r === "blackjack") return sum + Math.floor((stake * 5) / 2);
    if (r === "win") return sum + stake * 2;
    if (r === "push") return sum + stake;
    return sum;
  }, 0);
  return { payoutCents, results };
}

export const totalStake = (s: BjState) => s.hands.reduce((a, h) => a + h.stakeCents, 0);

/** O que o jogador pode ver: a carta fechada da banca fica `null` até a rodada acabar. */
export type BjView = {
  hands: (BjHand & { total: number; soft: boolean })[];
  active: number;
  dealer: (Card | null)[];
  dealerTotal: number;
  split: boolean;
  steps: number;
  done: boolean;
  actions: BjAction[];
  results: BjHandResult[] | null;
  payoutCents: number | null;
};

export function viewOf(s: BjState): BjView {
  const settled = s.done ? settle(s) : null;
  const dealer = s.done ? s.dealer : [s.dealer[0]!, null];
  return {
    hands: s.hands.map((h) => ({ ...h, ...handTotal(h.cards) })),
    active: s.active,
    dealer,
    dealerTotal: handTotal(dealer.filter((c): c is Card => c !== null)).total,
    split: s.split,
    steps: s.steps,
    done: s.done,
    actions: legalActions(s),
    results: settled?.results ?? null,
    payoutCents: settled?.payoutCents ?? null,
  };
}
