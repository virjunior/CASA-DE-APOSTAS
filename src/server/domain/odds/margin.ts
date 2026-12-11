/**
 * Margem da casa: probabilidade justa → odd (milésimos) e o caminho inverso.
 * Probabilidade é float (não é valor monetário); odd sai sempre inteira e arredondada PARA BAIXO,
 * para a margem efetiva nunca ficar abaixo da configurada.
 */

export const MIN_ODD_MILLI = 1010;
export const MAX_ODD_MILLI = 1_001_000;

/** Escada de preços: quanto maior a odd, maior o passo. */
const LADDER: { below: number; step: number }[] = [
  { below: 10_000, step: 10 },
  { below: 20_000, step: 50 },
  { below: 50_000, step: 500 },
  { below: 100_000, step: 1000 },
  { below: Infinity, step: 5000 },
];

export function ladderFloor(oddMilli: number): number {
  if (oddMilli < MIN_ODD_MILLI) return MIN_ODD_MILLI;
  if (oddMilli >= MAX_ODD_MILLI) return MAX_ODD_MILLI;
  const { step } = LADDER.find((r) => oddMilli < r.below)!;
  return Math.max(MIN_ODD_MILLI, Math.floor(oddMilli / step) * step);
}

function assertMargin(marginBps: number) {
  if (!Number.isInteger(marginBps) || marginBps < 0 || marginBps > 5000) {
    throw new RangeError(`margem inválida: ${marginBps} bps`);
  }
}

/**
 * Margem proporcional: cada probabilidade é inflada por (1 + m) e vira odd = 1 / p'.
 * Depois a odd desce para o degrau da escada.
 */
export function applyMargin(probs: readonly number[], marginBps: number): number[] {
  assertMargin(marginBps);
  const total = probs.reduce((a, b) => a + b, 0);
  if (Math.abs(total - 1) > 1e-6) throw new RangeError(`probabilidades somam ${total}, não 1`);
  if (probs.some((p) => !(p > 0))) throw new RangeError("probabilidade precisa ser > 0");
  const factor = 1 + marginBps / 10_000;
  return probs.map((p) => ladderFloor(Math.floor(1000 / (p * factor))));
}

/** Margem embutida num conjunto de odds, em pontos-base (Σ 1/odd − 1). */
export function overroundBps(oddsMilli: readonly number[]): number {
  const implied = oddsMilli.reduce((s, o) => s + 1000 / o, 0);
  return Math.round((implied - 1) * 10_000);
}

export type MarginRemoval = "proportional" | "power";

/**
 * Remove a margem de odds de mercado (de provider, por exemplo) para achar a probabilidade justa.
 * - proportional: divide cada 1/odd pela soma.
 * - power: acha k com Σ (1/odd)^k = 1. Tira mais do azarão, como as casas fazem na prática.
 */
export function removeMargin(
  oddsMilli: readonly number[],
  method: MarginRemoval,
): { probs: number[]; overroundBps: number } {
  if (oddsMilli.length < 2 || oddsMilli.some((o) => !Number.isInteger(o) || o <= 1000)) {
    throw new RangeError("odds inválidas para remover margem");
  }
  const implied = oddsMilli.map((o) => 1000 / o);
  const sum = implied.reduce((a, b) => a + b, 0);
  const bps = overroundBps(oddsMilli);

  if (method === "proportional" || sum <= 1) {
    return { probs: implied.map((q) => q / sum), overroundBps: bps };
  }

  // Σ q^k decresce com k; para soma > 1 a raiz está em k > 1.
  let lo = 1;
  let hi = 2;
  const f = (k: number) => implied.reduce((s, q) => s + q ** k, 0) - 1;
  while (f(hi) > 0) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) lo = mid;
    else hi = mid;
  }
  const k = (lo + hi) / 2;
  const raw = implied.map((q) => q ** k);
  const total = raw.reduce((a, b) => a + b, 0);
  return { probs: raw.map((p) => p / total), overroundBps: bps };
}

/**
 * Margem aplicada a cada probabilidade isoladamente, para mercados em que várias seleções ganham juntas
 * (placê: até 3 cavalos), onde as probabilidades não somam 1.
 */
export function applyMarginEach(probs: readonly number[], marginBps: number): number[] {
  assertMargin(marginBps);
  if (probs.some((p) => !(p > 0 && p <= 1))) throw new RangeError("probabilidade fora de (0, 1]");
  const factor = 1 + marginBps / 10_000;
  return probs.map((p) => ladderFloor(Math.floor(1000 / (p * factor))));
}
