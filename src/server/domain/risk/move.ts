/**
 * Odd que se move sozinha (fase 18, D45). A casa quer o livro equilibrado: dinheiro em cada resultado na mesma
 * proporção da chance dele. Quando um lado recebe mais do que a chance justifica, a odd dele cai e a dos outros
 * sobe, sem a margem da casa diminuir e dentro de um teto. É uma camada por cima da odd do modelo (D04 continua
 * valendo: o modelo e o simulador não mudam; o deslocamento fica gravado em `Selection.shiftBps`).
 */
import { ladderFloor, MAX_ODD_MILLI, MIN_ODD_MILLI } from "@/server/domain/odds/margin";
import type { RiskRules } from "./rules";

/** Mercados com resultados que se excluem e cobrem tudo: só neles o "livro por desfecho" faz sentido. */
export const BOOK_MARKET_TYPES: readonly string[] = [
  "MATCH_RESULT",
  "MONEYLINE",
  "TOTALS",
  "BTTS",
  "CORNERS_TOTAL",
  "CARDS_TOTAL",
  "RACE_WIN",
];

export type BookSelection = { id: string; oddMilli: number; handleCents: number };

/** Odd com o deslocamento aplicado. Sem deslocamento, a odd volta igual (não força a escada nela). */
export function applyShift(oddMilli: number, shiftBps: number): number {
  if (!shiftBps) return oddMilli;
  const raw = Math.floor((oddMilli * (10_000 + shiftBps)) / 10_000);
  return Math.min(MAX_ODD_MILLI, Math.max(MIN_ODD_MILLI, ladderFloor(raw)));
}

/** Soma das probabilidades implícitas (1 = livro sem margem; acima de 1, a margem da casa). */
function overround(odds: readonly number[]): number {
  return odds.reduce((a, o) => a + 1000 / o, 0);
}

/**
 * Deslocamento de cada seleção, em pontos-base sobre a odd do modelo (−500 = odd 5% menor).
 * `oddMilli` é a odd do modelo (sem deslocamento); `handleCents`, o dinheiro das apostas simples abertas nela.
 */
export function oddShifts(
  sels: readonly BookSelection[],
  rules: RiskRules,
): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(sels.map((s) => [s.id, 0]));
  const total = sels.reduce((a, s) => a + Math.max(0, s.handleCents), 0);
  if (sels.length < 2 || total <= 0 || total < rules.moveMinHandleCents) return out;

  const p = sels.map((s) => 1000 / s.oddMilli);
  const P = p.reduce((a, x) => a + x, 0);
  const weight = Math.min(1, total / rules.moveFullHandleCents);
  const k = (rules.moveGainBps / 10_000) * weight;
  const cap = rules.moveCapBps / 10_000;

  // Probabilidade nova: a implícita mais a diferença entre a fatia do dinheiro e a chance justa. A soma das
  // diferenças é zero, então a margem fica igual antes do teto.
  const wanted = sels.map((s, i) => {
    const share = Math.max(0, s.handleCents) / total;
    const q = p[i]! / P;
    const next = Math.max(p[i]! * 0.01, p[i]! + k * (share - q) * P);
    const shift = p[i]! / next - 1; // odd nova ÷ odd velha − 1
    return Math.max(-cap, Math.min(cap, shift));
  });

  // O teto pode ter cortado só a queda de um lado e deixado a alta do outro: a margem cairia. Reduz as altas até
  // a margem voltar a ser no mínimo a de antes (com as altas zeradas, todas as odds só caem: margem maior).
  const odds = (alpha: number) =>
    sels.map((s, i) => {
      const sh = wanted[i]! > 0 ? wanted[i]! * alpha : wanted[i]!;
      return applyShift(s.oddMilli, Math.round(sh * 10_000));
    });
  const base = overround(sels.map((s) => s.oddMilli));
  let alpha = 1;
  if (overround(odds(1)) < base - 1e-12) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (overround(odds(mid)) >= base - 1e-12) lo = mid;
      else hi = mid;
    }
    alpha = lo;
  }
  sels.forEach((s, i) => {
    const sh = wanted[i]! > 0 ? wanted[i]! * alpha : wanted[i]!;
    out[s.id] = Math.round(sh * 10_000) || 0;
  });
  return out;
}
