/**
 * Roleta europeia (um zero), regras puras. 37 casas: 0 a 36.
 *
 * Pagamento em "retorno total" (aposta incluída): número 36×, dúzia e coluna 3×, chances simples 2×.
 * No zero, toda chance simples, dúzia e coluna perde (sem "en prison"). Margem da casa: 1/37 ≈ 2,70% em
 * qualquer aposta, e RTP 36/37 ≈ 97,30%.
 */
import { fairFloats, fairInt } from "./fair";

export const POCKETS = 37;
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
/** Ordem das casas na roda europeia, a partir do zero, no sentido horário. */
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14,
  31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;
/** RTP teórico em pontos-base (36/37 = 97,297...%). */
export const ROULETTE_RTP_BPS = 9730;

export type PocketColor = "green" | "red" | "black";
export const pocketColor = (n: number): PocketColor =>
  n === 0 ? "green" : RED.has(n) ? "red" : "black";

export type RouletteBet =
  | { kind: "straight"; n: number }
  | { kind: "red" | "black" | "even" | "odd" | "low" | "high" }
  | { kind: "dozen" | "column"; n: 1 | 2 | 3 };

export type RouletteChip = { bet: RouletteBet; stakeCents: number };

export const MAX_ROULETTE_CHIPS = 40;

/** Retorno total por unidade apostada (aposta incluída). */
export function multiplier(bet: RouletteBet): number {
  switch (bet.kind) {
    case "straight":
      return 36;
    case "dozen":
    case "column":
      return 3;
    default:
      return 2;
  }
}

export function wins(bet: RouletteBet, n: number): boolean {
  if (bet.kind === "straight") return bet.n === n;
  if (n === 0) return false;
  switch (bet.kind) {
    case "red":
      return RED.has(n);
    case "black":
      return !RED.has(n);
    case "even":
      return n % 2 === 0;
    case "odd":
      return n % 2 === 1;
    case "low":
      return n <= 18;
    case "high":
      return n >= 19;
    case "dozen":
      return Math.ceil(n / 12) === bet.n;
    case "column":
      return ((n - 1) % 3) + 1 === bet.n;
  }
}

export function validBet(bet: RouletteBet): boolean {
  if (bet.kind === "straight") return Number.isInteger(bet.n) && bet.n >= 0 && bet.n < POCKETS;
  if (bet.kind === "dozen" || bet.kind === "column") return [1, 2, 3].includes(bet.n);
  return true;
}

/** Chave estável de uma aposta (para juntar fichas no mesmo lugar). */
export function betKey(bet: RouletteBet): string {
  return "n" in bet ? `${bet.kind}:${bet.n}` : bet.kind;
}

/** Casa sorteada a partir das sementes. */
export function spinPocket(serverSeed: string, clientSeed: string, nonce: number): number {
  return fairInt(fairFloats(serverSeed, clientSeed, nonce, 1)[0]!, POCKETS);
}

/** Quanto volta ao jogador (centavos inteiros: aposta × multiplicador, sem arredondamento). */
export function roulettePayoutCents(chips: readonly RouletteChip[], n: number): number {
  return chips.reduce((sum, c) => sum + (wins(c.bet, n) ? c.stakeCents * multiplier(c.bet) : 0), 0);
}

export function rouletteBetLabel(bet: RouletteBet): string {
  switch (bet.kind) {
    case "straight":
      return `Número ${bet.n}`;
    case "red":
      return "Vermelho";
    case "black":
      return "Preto";
    case "even":
      return "Par";
    case "odd":
      return "Ímpar";
    case "low":
      return "1 a 18";
    case "high":
      return "19 a 36";
    case "dozen":
      return `${bet.n}ª dúzia (${bet.n * 12 - 11} a ${bet.n * 12})`;
    case "column":
      return `${bet.n}ª coluna`;
  }
}

/** Chance de ganhar em fração exata (casas vencedoras / 37). */
export function winningPockets(bet: RouletteBet): number {
  let k = 0;
  for (let n = 0; n < POCKETS; n++) if (wins(bet, n)) k++;
  return k;
}
