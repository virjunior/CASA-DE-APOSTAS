/**
 * Caça-níquel de 3 rolos e uma linha (D39). Cada rolo é uma fita de 32 posições; o sorteio escolhe uma posição
 * por rolo, e vale o símbolo do meio. Acima e abaixo dele aparecem os vizinhos da fita, só para ver.
 *
 * - Paga quem forma a linha da esquerda para a direita: três iguais, ou os dois primeiros iguais.
 * - A fita tem 13 cerejas, 8 trevos, 5 sinos, 3 estrelas, 2 diamantes e 1 raio: a chance de cada símbolo num rolo
 *   é a quantidade dele dividida por 32. Com a tabela abaixo, o retorno exato é 31.998 / 32.768 = 97,65%.
 * - Tabela fixa, como a da roleta: não segue a margem do admin (mudar a margem mudaria a tabela na tela).
 * - Prêmio limitado a 1.000.000 de créditos, o mesmo teto do bilhete.
 */
import { MAX_RETURN_CENTS } from "@/server/domain/betting/slip";

export const SLOT_SYMBOLS = ["cherry", "clover", "bell", "star", "gem", "bolt"] as const;
export type SlotSymbol = (typeof SLOT_SYMBOLS)[number];

export const SLOT_NAMES: Record<SlotSymbol, { one: string; many: string }> = {
  cherry: { one: "cereja", many: "cerejas" },
  clover: { one: "trevo", many: "trevos" },
  bell: { one: "sino", many: "sinos" },
  star: { one: "estrela", many: "estrelas" },
  gem: { one: "diamante", many: "diamantes" },
  bolt: { one: "raio", many: "raios" },
};

const C = "cherry";
const T = "clover";
const S = "bell";
const E = "star";
const D = "gem";
const R = "bolt";

/** A fita, igual nos três rolos. A ordem só espalha os símbolos; a chance vem da quantidade de cada um. */
export const SLOT_STRIP: readonly SlotSymbol[] = [
  C, T, C, S, C, T, C, E, C, T, S, C, D, C, T, C,
  S, T, C, E, C, T, R, C, S, T, C, D, S, T, E, C,
]; // prettier-ignore

export const SLOT_STOPS = SLOT_STRIP.length; // 32
export const SLOT_REELS = 3;

/** Multiplicador (retorno total, com a aposta) para três iguais e para os dois primeiros iguais. */
export const SLOT_PAYTABLE: Record<SlotSymbol, { three: number; two: number }> = {
  bolt: { three: 1000, two: 10 },
  gem: { three: 200, two: 5 },
  star: { three: 100, two: 3 },
  bell: { three: 40, two: 2 },
  clover: { three: 10, two: 1 },
  cherry: { three: 4, two: 1 },
};

/** Retorno teórico em pontos-base (97,65%), conferido no teste contando todas as 32³ combinações. */
export const SLOT_RTP_BPS = 9765;

export const symbolAt = (stop: number) =>
  SLOT_STRIP[((stop % SLOT_STOPS) + SLOT_STOPS) % SLOT_STOPS]!;

export type SlotLine = { symbol: SlotSymbol; count: 2 | 3; multiplier: number } | null;

/** O que a linha do meio formou. */
export function slotLine(symbols: readonly SlotSymbol[]): SlotLine {
  const [a, b, c] = symbols;
  if (!a || a !== b) return null;
  const pay = SLOT_PAYTABLE[a];
  return a === c
    ? { symbol: a, count: 3, multiplier: pay.three }
    : { symbol: a, count: 2, multiplier: pay.two };
}

export function slotPayoutCents(stakeCents: number, line: SlotLine): number {
  if (!line) return 0;
  return Math.min(stakeCents * line.multiplier, MAX_RETURN_CENTS);
}

export type SlotOutcome = {
  stops: number[];
  symbols: SlotSymbol[];
  line: SlotLine;
};

export function slotOutcome(stops: readonly number[]): SlotOutcome {
  const symbols = stops.map(symbolAt);
  return { stops: [...stops], symbols, line: slotLine(symbols) };
}

/** Texto do resultado, para a tela e para o leitor de tela. */
export function slotLineText(line: SlotLine): string {
  if (!line) return "Nenhuma combinação";
  const n = SLOT_NAMES[line.symbol];
  const two = line.symbol === "cherry" || line.symbol === "star" ? "Duas" : "Dois";
  return line.count === 3 ? `Três ${n.many}` : `${two} ${n.many} no começo`;
}
