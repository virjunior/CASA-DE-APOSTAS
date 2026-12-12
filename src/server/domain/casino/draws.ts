/**
 * Sorteios dos jogos a partir das sementes (D31). Ficam fora dos módulos de regra porque usam `node:crypto`:
 * as telas importam as regras (rótulos, contas de prêmio) e, se importassem isto, o Next embutiria um
 * polyfill de crypto de ~450 KB no navegador. Só o servidor (e os testes) importam este arquivo.
 */
import type { Card, Draw } from "./blackjack";
import { CRASH_EDGE_BPS, crashPointX100 } from "./crash";
import { fairFloats, fairInt } from "./fair";
import { MINES_CELLS } from "./mines";
import { POCKETS } from "./roulette";
import { SLOT_REELS, SLOT_STOPS } from "./slot";

/** Roleta: casa sorteada. */
export function spinPocket(serverSeed: string, clientSeed: string, nonce: number): number {
  return fairInt(fairFloats(serverSeed, clientSeed, nonce, 1)[0]!, POCKETS);
}

/** Blackjack: carta `index` da rodada `nonce`, um número do HMAC por carta, de 52. */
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

/** Crash: ponto de queda (centésimos). */
export function fairCrashPoint(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  edgeBps = CRASH_EDGE_BPS,
): number {
  return crashPointX100(fairFloats(serverSeed, clientSeed, nonce, 1)[0]!, edgeBps);
}

/** Plinko: o caminho da bola, um número por fileira; abaixo de 0,5 vai para a esquerda (0), senão direita (1). */
export function plinkoPath(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  rows: number,
): number[] {
  return fairFloats(serverSeed, clientSeed, nonce, rows).map((f) => (f < 0.5 ? 0 : 1));
}

/** Caça-níquel: posição de parada de cada rolo, um número do HMAC por rolo, de 32. */
export function slotStops(serverSeed: string, clientSeed: string, nonce: number): number[] {
  return fairFloats(serverSeed, clientSeed, nonce, SLOT_REELS).map((f) => fairInt(f, SLOT_STOPS));
}

/** Mines: posições das minas (0 a 24, da esquerda para a direita e de cima para baixo), em ordem crescente. */
export function placeMines(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  count: number,
): number[] {
  const floats = fairFloats(serverSeed, clientSeed, nonce, count);
  const free = Array.from({ length: MINES_CELLS }, (_, i) => i);
  const mines: number[] = [];
  for (let i = 0; i < count; i++) mines.push(free.splice(fairInt(floats[i]!, free.length), 1)[0]!);
  return mines.sort((a, b) => a - b);
}
