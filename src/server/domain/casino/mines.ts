/**
 * Mines (fase 16c, D37): grade de 5×5 com 1 a 24 minas. Cada casa aberta sem mina aumenta o prêmio; uma mina
 * acaba a rodada sem prêmio. O jogador pode sair a qualquer momento depois da primeira casa.
 *
 * - As minas saem do sorteio verificável na abertura da rodada: para a i-ésima mina, um número escolhe uma das
 *   `25 − i` casas que sobraram (sorteio sem reposição).
 * - Prêmio depois de `k` casas: aposta × (1 − margem) × C(25, k) / C(25 − minas, k). É o inverso exato da chance
 *   de sobreviver às `k` casas, menos a margem: qualquer jeito de jogar devolve em média `1 − margem` (RTP 99%).
 * - Prêmio limitado a 1.000.000 de créditos, o mesmo teto do bilhete: ao chegar nele a rodada sai sozinha.
 */
import { MAX_RETURN_CENTS } from "@/server/domain/betting/slip";

export const MINES_CELLS = 25;
export const MINES_MIN = 1;
export const MINES_MAX = 24;
export const MINES_EDGE_BPS = 100;
// O sorteio das minas (`placeMines`) fica em ./draws, junto dos outros que usam node:crypto.

/** Razão C(25, k) / C(25 − minas, k) como fração de inteiros. */
function odds(mineCount: number, k: number): { num: bigint; den: bigint } {
  let num = 1n;
  let den = 1n;
  for (let i = 0; i < k; i++) {
    num *= BigInt(MINES_CELLS - i);
    den *= BigInt(MINES_CELLS - mineCount - i);
  }
  return { num, den };
}

/** Multiplicador em centésimos depois de `k` casas (para mostrar). */
export function minesX100(mineCount: number, k: number, edgeBps = MINES_EDGE_BPS): number {
  const { num, den } = odds(mineCount, k);
  return Number((100n * BigInt(10_000 - edgeBps) * num) / (10_000n * den));
}

/** Prêmio exato em centavos depois de `k` casas, com o teto. */
export function minesPayoutCents(
  stakeCents: number,
  mineCount: number,
  k: number,
  edgeBps = MINES_EDGE_BPS,
): number {
  const { num, den } = odds(mineCount, k);
  const exact = (BigInt(stakeCents) * BigInt(10_000 - edgeBps) * num) / (10_000n * den);
  return exact > BigInt(MAX_RETURN_CENTS) ? MAX_RETURN_CENTS : Number(exact);
}

export type MinesStatus = "playing" | "cashed" | "boom";

export type MinesState = {
  stakeCents: number;
  edgeBps: number;
  mineCount: number;
  mines: number[];
  /** Casas abertas sem mina, na ordem em que foram abertas. */
  revealed: number[];
  status: MinesStatus;
  /** A casa com mina que acabou a rodada. */
  hit: number | null;
  /** Ações já feitas (abrir ou sair): a tela manda o que viu, e clique repetido não conta duas vezes. */
  steps: number;
};

export function newMines(input: {
  stakeCents: number;
  mineCount: number;
  mines: number[];
  edgeBps: number;
}): MinesState {
  return { ...input, revealed: [], status: "playing", hit: null, steps: 0 };
}

export const validCell = (cell: number) =>
  Number.isInteger(cell) && cell >= 0 && cell < MINES_CELLS;

export function canReveal(s: MinesState, cell: number) {
  return s.status === "playing" && validCell(cell) && !s.revealed.includes(cell);
}

export const canCashOut = (s: MinesState) => s.status === "playing" && s.revealed.length > 0;

export function reveal(s: MinesState, cell: number): MinesState {
  if (!canReveal(s, cell)) return s;
  const steps = s.steps + 1;
  if (s.mines.includes(cell)) return { ...s, status: "boom", hit: cell, steps };
  const revealed = [...s.revealed, cell];
  const next = { ...s, revealed, steps };
  const allSafe = revealed.length === MINES_CELLS - s.mineCount;
  const capped =
    minesPayoutCents(s.stakeCents, s.mineCount, revealed.length, s.edgeBps) >= MAX_RETURN_CENTS;
  return allSafe || capped ? { ...next, status: "cashed" } : next;
}

export function cashOutMines(s: MinesState): MinesState {
  return canCashOut(s) ? { ...s, status: "cashed", steps: s.steps + 1 } : s;
}

export const minesPayout = (s: MinesState) =>
  s.status === "cashed"
    ? minesPayoutCents(s.stakeCents, s.mineCount, s.revealed.length, s.edgeBps)
    : 0;

export type MinesView = Omit<MinesState, "mines"> & {
  /** Só aparece quando a rodada acaba. */
  mines: number[] | null;
  /** Multiplicador atual e o da próxima casa, em centésimos. */
  x100: number;
  nextX100: number | null;
  payoutCents: number;
};

export function minesView(s: MinesState): MinesView {
  const done = s.status !== "playing";
  const k = s.revealed.length;
  return {
    ...s,
    mines: done ? s.mines : null,
    x100: k ? minesX100(s.mineCount, k, s.edgeBps) : 0,
    nextX100:
      !done && k < MINES_CELLS - s.mineCount ? minesX100(s.mineCount, k + 1, s.edgeBps) : null,
    payoutCents: done ? minesPayout(s) : 0,
  };
}
