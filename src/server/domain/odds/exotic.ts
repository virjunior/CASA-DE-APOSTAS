/**
 * Exata (1º e 2º na ordem) e trifeta (1º, 2º e 3º na ordem). Probabilidade pelo modelo de Harville: depois de cada
 * chegada, a chance dos que restam é a de vitória renormalizada. As seleções são criadas sob demanda (D21): um
 * páreo de 12 tem 132 exatas e 1.320 trifetas, e quase nenhuma é apostada.
 */
import { applyMarginEach } from "./margin";
import { raceWinProbabilities } from "./models";

export type ExoticType = "RACE_EXACTA" | "RACE_TRIFECTA";
export const EXOTIC_SIZE: Record<ExoticType, number> = { RACE_EXACTA: 2, RACE_TRIFECTA: 3 };
const PREFIX: Record<ExoticType, string> = { RACE_EXACTA: "EXACTA", RACE_TRIFECTA: "TRIFECTA" };
/** Margem das apostas combinadas do turfe: maior que a do vencedor, como é costume. */
export const EXOTIC_MARGIN_BPS = 2000;

export const exoticCode = (type: ExoticType, numbers: readonly number[]) =>
  `${PREFIX[type]}:${numbers.join("-")}`;

/** Números na ordem pedida, ou `null` se o código não é de exata/trifeta. */
export function parseExoticCode(code: string): { type: ExoticType; numbers: number[] } | null {
  const m = /^(EXACTA|TRIFECTA):(\d+(?:-\d+){1,2})$/.exec(code);
  if (!m) return null;
  const type: ExoticType = m[1] === "EXACTA" ? "RACE_EXACTA" : "RACE_TRIFECTA";
  const numbers = m[2]!.split("-").map(Number);
  if (numbers.length !== EXOTIC_SIZE[type] || new Set(numbers).size !== numbers.length) return null;
  return { type, numbers };
}

/** P(os índices `order` chegarem exatamente nessa ordem nas primeiras posições). */
export function harvilleOrder(win: readonly number[], order: readonly number[]): number {
  let p = 1;
  let used = 0;
  for (const i of order) {
    const w = win[i]!;
    p *= w / (1 - used);
    used += w;
  }
  return p;
}

export type ExoticRunner = { number: number; rating: number; scratched?: boolean };

/** Seleção de exata/trifeta para os números pedidos; `null` se algum não corre ou se a combinação é inválida. */
export function exoticSelection(
  runners: readonly ExoticRunner[],
  type: ExoticType,
  numbers: readonly number[],
  marginBps: number,
): { code: string; label: string; probability: number; oddMilli: number } | null {
  if (numbers.length !== EXOTIC_SIZE[type] || new Set(numbers).size !== numbers.length) return null;
  const field = runners.filter((r) => !r.scratched);
  if (field.length <= numbers.length) return null;
  const idx = numbers.map((n) => field.findIndex((r) => r.number === n));
  if (idx.some((i) => i < 0)) return null;
  const win = raceWinProbabilities(field.map((r) => r.rating));
  const probability = harvilleOrder(win, idx);
  if (!(probability > 0)) return null;
  return {
    code: exoticCode(type, numbers),
    label: numbers.join(" → "),
    probability,
    oddMilli: applyMarginEach([probability], marginBps)[0]!,
  };
}

/** Resultado de uma exata/trifeta pela ordem de chegada (números de quem correu). */
export function settleExotic(
  code: string,
  order: readonly number[],
): "WIN" | "LOSE" | "VOID" | null {
  const parsed = parseExoticCode(code);
  if (!parsed) return null;
  if (parsed.numbers.some((n) => !order.includes(n))) return "VOID"; // algum não correu
  return parsed.numbers.every((n, i) => order[i] === n) ? "WIN" : "LOSE";
}
