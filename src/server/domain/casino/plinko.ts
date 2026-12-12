/**
 * Plinko (D41): a bola desce por `linhas` fileiras de pinos e, em cada uma, vai para a esquerda ou para a direita
 * com 50% de chance. A casa onde cai é o número de vezes que foi para a direita (0 a `linhas`).
 *
 * - O caminho sai do sorteio verificável: um número por fileira, abaixo de 0,5 é esquerda.
 * - A chance de cada casa é C(linhas, k) / 2^linhas: o meio é comum, as pontas são raras e pagam mais.
 * - Tabelas fixas por linhas (8, 12, 16) e risco (baixo, médio, alto), com retorno entre 98,8% e 99%,
 *   conferido no teste pela conta exata. Como no caça-níquel, não seguem a margem do admin.
 * - Prêmio limitado a 1.000.000 de créditos, o mesmo teto do bilhete.
 */
import { MAX_RETURN_CENTS } from "@/server/domain/betting/slip";

export const PLINKO_ROWS = [8, 12, 16] as const;
export type PlinkoRows = (typeof PLINKO_ROWS)[number];
export const PLINKO_RISKS = ["low", "medium", "high"] as const;
export type PlinkoRisk = (typeof PLINKO_RISKS)[number];

export const RISK_NAME: Record<PlinkoRisk, string> = {
  low: "baixo",
  medium: "médio",
  high: "alto",
};

/** Metade de cada tabela, da ponta até o meio, em centésimos do multiplicador. A outra metade é o espelho. */
const HALF: Record<PlinkoRows, Record<PlinkoRisk, number[]>> = {
  8: {
    low: [560, 210, 110, 100, 50],
    medium: [1300, 300, 130, 70, 40],
    high: [2900, 400, 149, 30, 20],
  },
  12: {
    low: [1000, 300, 160, 140, 110, 100, 50],
    medium: [3300, 1100, 400, 200, 110, 60, 30],
    high: [17000, 2400, 800, 200, 70, 20, 20],
  },
  16: {
    low: [1600, 900, 200, 140, 140, 120, 110, 100, 50],
    medium: [11000, 4100, 1000, 500, 300, 150, 100, 50, 30],
    high: [100000, 13000, 2600, 900, 400, 200, 20, 20, 20],
  },
};

export const validPlinko = (rows: number, risk: string): rows is PlinkoRows =>
  (PLINKO_ROWS as readonly number[]).includes(rows) &&
  (PLINKO_RISKS as readonly string[]).includes(risk);

/** Multiplicador de cada casa, da esquerda para a direita, em centésimos (`linhas + 1` casas). */
export function plinkoTable(rows: PlinkoRows, risk: PlinkoRisk): number[] {
  const half = HALF[rows][risk];
  return [...half, ...half.slice(0, -1).reverse()];
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/** Chance de cada casa como fração `C(n, k) / 2^n`: devolve os numeradores e o denominador. */
export function plinkoOdds(rows: PlinkoRows): { counts: number[]; total: number } {
  return {
    counts: Array.from({ length: rows + 1 }, (_, k) => binomial(rows, k)),
    total: 2 ** rows,
  };
}

/** Retorno exato da tabela, em pontos-base (sem arredondar para cima). */
export function plinkoRtpBps(rows: PlinkoRows, risk: PlinkoRisk): number {
  const table = plinkoTable(rows, risk);
  const { counts, total } = plinkoOdds(rows);
  const paid = table.reduce((a, x, k) => a + x * counts[k]!, 0); // centésimos × casos
  return Math.floor((paid * 100) / total);
}

/** Retorno teórico do jogo para o painel admin: a média das nove mesas. */
export const PLINKO_RTP_BPS = Math.round(
  PLINKO_ROWS.flatMap((r) => PLINKO_RISKS.map((k) => plinkoRtpBps(r, k))).reduce(
    (a, b) => a + b,
    0,
  ) / 9,
);

/** Casa final a partir do caminho (0 = esquerda, 1 = direita em cada fileira). */
export const plinkoBucket = (path: readonly number[]) => path.reduce((a, b) => a + b, 0);

export function plinkoPayoutCents(stakeCents: number, x100: number): number {
  return Math.min(Math.floor((stakeCents * x100) / 100), MAX_RETURN_CENTS);
}

export type PlinkoOutcome = { rows: PlinkoRows; risk: PlinkoRisk; path: number[]; bucket: number; x100: number };

export function plinkoOutcome(rows: PlinkoRows, risk: PlinkoRisk, path: number[]): PlinkoOutcome {
  const bucket = plinkoBucket(path);
  return { rows, risk, path, bucket, x100: plinkoTable(rows, risk)[bucket]! };
}
