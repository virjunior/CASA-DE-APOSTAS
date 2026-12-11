/**
 * Cash out: quanto a casa paga agora para encerrar a aposta.
 *
 * Cada perna ainda em aberto vale `odd feita ÷ odd atual` (a odd atual já tem a margem da casa, então a oferta fica
 * abaixo do valor justo na mesma medida do pré-jogo). Pernas já resolvidas entram pelo resultado (vitória = odd,
 * meia vitória, devolução...). Sistema = soma das linhas. Tudo em inteiros: BigInt e arredondamento para baixo.
 */
import { factor2000, type LegResult } from "./settle";
import { binomial, combinations, parseSystem } from "./slip";

export const FULL_BPS = 10_000;
/** Frações oferecidas na tela (do que ainda está em jogo). */
export const CASHOUT_FRACTIONS_BPS = [2_500, 5_000, 7_500, 10_000] as const;
/** Abaixo disso não vale a operação (e evita sobra de centavos). */
export const MIN_CASHOUT_CENTS = 10;

export type CashOutLeg = {
  /** Odd com que a perna foi apostada. */
  oddMilli: number;
  result: LegResult;
  /** Odd de agora; `null` = mercado fechado ou suspenso (sem cash out enquanto isso). */
  currentOddMilli: number | null;
};

export type CashOutBet = {
  kind: "SINGLE" | "MULTIPLE" | "SYSTEM" | "BUILDER";
  systemSpec: string | null;
  stakeCents: number;
  /** Quanto da aposta já foi encerrado, em pontos-base. */
  cashedOutBps: number;
  legs: CashOutLeg[];
};

function lineValue(stakeCents: number, legs: readonly CashOutLeg[]): { num: bigint; den: bigint } {
  let num = BigInt(stakeCents);
  let den = 1n;
  for (const l of legs) {
    if (l.result === "PENDING") {
      num *= BigInt(l.oddMilli);
      den *= BigInt(l.currentOddMilli!);
    } else {
      num *= factor2000(l.result, l.oddMilli);
      den *= 2000n;
    }
  }
  return { num, den };
}

/**
 * Valor de encerrar tudo o que resta da aposta, em centavos; `null` quando não há cash out
 * (nada pendente, perna perdida, mercado suspenso ou valor irrisório).
 */
export function cashOutValueCents(bet: CashOutBet): number | null {
  if (bet.kind === "BUILDER") return null; // odd correlacionada: sem cotação de saída
  const pending = bet.legs.filter((l) => l.result === "PENDING");
  if (!pending.length) return null; // já dá para liquidar
  if (pending.some((l) => l.currentOddMilli === null || l.currentOddMilli < 1001)) return null;
  if (bet.kind !== "SYSTEM" && bet.legs.some((l) => l.result === "LOSE")) return null;
  const remaining = FULL_BPS - bet.cashedOutBps;
  if (remaining <= 0) return null;

  let total = 0n;
  if (bet.kind === "SYSTEM") {
    const { k, n } = parseSystem(bet.systemSpec ?? "");
    if (n !== bet.legs.length)
      throw new Error(`sistema ${bet.systemSpec} com ${bet.legs.length} pernas`);
    const lines = BigInt(binomial(n, k));
    for (const idx of combinations(n, k)) {
      const { num, den } = lineValue(
        bet.stakeCents,
        idx.map((i) => bet.legs[i]!),
      );
      total += (num * BigInt(remaining)) / (den * lines * BigInt(FULL_BPS));
    }
  } else {
    const { num, den } = lineValue(bet.stakeCents, bet.legs);
    total = (num * BigInt(remaining)) / (den * BigInt(FULL_BPS));
  }
  const value = Number(total);
  return value >= MIN_CASHOUT_CENTS ? value : null;
}

/**
 * Encerra `fractionBps` do que resta (2500 = um quarto). Devolve o valor pago e a fração da aposta original que
 * passa a estar encerrada. A fração total fecha em 10000 quando a pessoa encerra o resto.
 */
export function partialCashOut(
  bet: CashOutBet,
  fractionBps: number,
): { amountCents: number; cashedOutBps: number; full: boolean } | null {
  if (!Number.isInteger(fractionBps) || fractionBps <= 0 || fractionBps > FULL_BPS) return null;
  const value = cashOutValueCents(bet);
  if (value === null) return null;
  const remaining = FULL_BPS - bet.cashedOutBps;
  const full = fractionBps === FULL_BPS;
  const amountCents = full ? value : Math.floor((value * fractionBps) / FULL_BPS);
  if (amountCents < MIN_CASHOUT_CENTS) return null;
  const cashedOutBps = full
    ? FULL_BPS
    : bet.cashedOutBps + Math.floor((remaining * fractionBps) / FULL_BPS);
  return { amountCents, cashedOutBps, full };
}

/** Retorno da liquidação para a parte que não foi encerrada. */
export function remainingReturnCents(returnCents: number, cashedOutBps: number): number {
  return Math.floor((returnCents * (FULL_BPS - cashedOutBps)) / FULL_BPS);
}
