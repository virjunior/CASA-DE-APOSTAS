/**
 * Calculadora da página "Como funcionam as odds". Tudo em inteiros: odd em milésimos, probabilidade em pontos-base
 * (1% = 100 bps), dinheiro em centavos. Roda no navegador, então não importa nada do servidor.
 */
import { overroundBps, removeMargin } from "@/server/domain/odds/margin";
import { potentialReturnCents } from "@/server/domain/money/return";

export const MIN_CALC_ODD = 1010;
export const MAX_CALC_ODD = 1_000_000;

/** "2,15" ou "2.15" → 2150. Null se não for uma odd decimal válida (de 1,01 a 1000). */
export function parseOdd(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,3})?$/.test(t)) return null;
  const [whole, frac = ""] = t.split(".");
  const milli = Number(whole) * 1000 + Number(frac.padEnd(3, "0"));
  return milli >= MIN_CALC_ODD && milli <= MAX_CALC_ODD ? milli : null;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Odd fracionária (estilo britânico): lucro / aposta. 2,50 → "3/2"; 1,909 → "909/1000". */
export function toFractional(oddMilli: number): string {
  const num = oddMilli - 1000;
  const g = gcd(num, 1000);
  return `${num / g}/${1000 / g}`;
}

/**
 * Odd americana: a partir de 2,00, o lucro de uma aposta de 100 ("+150"); abaixo, quanto apostar para lucrar 100
 * ("−200"). Arredondada para o inteiro mais próximo, como se publica.
 */
export function toAmerican(oddMilli: number): string {
  if (oddMilli >= 2000) return `+${Math.round((oddMilli - 1000) / 10)}`;
  return `−${Math.round(100_000 / (oddMilli - 1000))}`;
}

/** Probabilidade implícita da odd, em pontos-base: 1 / odd. 2,00 → 5000 (50%). */
export function impliedBps(oddMilli: number): number {
  return Math.round(10_000_000 / oddMilli);
}

/** Pontos-base → "52,4%". */
export function formatBps(bps: number): string {
  const sign = bps < 0 ? "−" : "";
  const abs = Math.abs(bps);
  const tenths = Math.round(abs / 10);
  return `${sign}${Math.floor(tenths / 10)},${tenths % 10}%`;
}

export type StakeResult = { returnCents: number; profitCents: number };

/** Retorno e lucro de uma aposta simples: retorno = floor(stake × odd / 1000), a mesma conta do bilhete. */
export function stakeResult(stakeCents: number, oddMilli: number): StakeResult {
  const returnCents = potentialReturnCents(stakeCents, oddMilli);
  return { returnCents, profitCents: returnCents - stakeCents };
}

export type MarketAnalysis = {
  /** Soma das probabilidades implícitas, em bps (10000 = 100%). */
  bookBps: number;
  /** Margem embutida (overround), em bps. */
  marginBps: number;
  /** Por seleção: probabilidade justa (sem margem, proporcional) e a odd justa correspondente. */
  fair: { probBps: number; fairOddMilli: number }[];
};

/** Margem de um mercado completo (todas as seleções) e as odds sem ela. */
export function analyzeMarket(oddsMilli: readonly number[]): MarketAnalysis {
  const { probs } = removeMargin(oddsMilli, "proportional");
  const marginBps = overroundBps(oddsMilli);
  return {
    bookBps: 10_000 + marginBps,
    marginBps,
    fair: probs.map((p) => ({
      probBps: Math.round(p * 10_000),
      fairOddMilli: Math.round(1000 / p),
    })),
  };
}
