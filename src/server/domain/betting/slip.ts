/**
 * Regras do bilhete, em TypeScript puro (sem banco). Dinheiro em centavos, odds em milésimos (D06).
 *
 * - Simples: uma aposta por seleção.
 * - Múltipla: todas as seleções numa aposta só; a odd é o produto. Seleções de eventos diferentes.
 * - Sistema k/n: todas as combinações de k entre n seleções; o valor digitado é **por combinação**
 *   (aposta total = valor × número de combinações). Cada combinação é uma múltipla de k.
 *
 * Retorno = floor(stake × Π odd / 1000^k), calculado em BigInt: nunca float e nunca arredonda no meio do caminho.
 */

export const MIN_STAKE_CENTS = 100; // 1,00 crédito
export const MAX_STAKE_CENTS = 1_000_000; // 10.000 créditos por aposta
export const MAX_RETURN_CENTS = 100_000_000; // 1.000.000 de créditos
export const MAX_LEGS = 20;
export const MAX_SYSTEM_SELECTIONS = 8;

export type Leg = { selectionId: string; eventId: string; oddMilli: number };

export class SlipError extends Error {
  constructor(
    public readonly code:
      | "EMPTY"
      | "STAKE_TOO_LOW"
      | "STAKE_TOO_HIGH"
      | "STAKE_INVALID"
      | "SAME_EVENT"
      | "TOO_FEW"
      | "TOO_MANY"
      | "SYSTEM_INVALID"
      | "RETURN_TOO_HIGH"
      | "ODD_INVALID",
    message: string,
  ) {
    super(message);
    this.name = "SlipError";
  }
}

const MILLI = 1000n;

function assertOdd(odd: number) {
  if (!Number.isSafeInteger(odd) || odd < 1000)
    throw new SlipError("ODD_INVALID", `odd inválida: ${odd}`);
}

export function assertStake(stakeCents: number) {
  if (!Number.isSafeInteger(stakeCents)) throw new SlipError("STAKE_INVALID", "valor inválido");
  if (stakeCents < MIN_STAKE_CENTS) throw new SlipError("STAKE_TOO_LOW", "valor abaixo do mínimo");
  if (stakeCents > MAX_STAKE_CENTS) throw new SlipError("STAKE_TOO_HIGH", "valor acima do máximo");
}

/** Retorno de uma combinação: floor(stake × Π odd / 1000^k). */
export function comboReturnCents(stakeCents: number, odds: readonly number[]): number {
  odds.forEach(assertOdd);
  let num = BigInt(stakeCents);
  let den = 1n;
  for (const o of odds) {
    num *= BigInt(o);
    den *= MILLI;
  }
  return Number(num / den);
}

/** Odd combinada para mostrar (milésimos, arredondada para baixo). */
export function combinedOddMilli(odds: readonly number[]): number {
  if (odds.length === 0) return 1000;
  odds.forEach(assertOdd);
  let num = 1n;
  for (const o of odds) num *= BigInt(o);
  const den = MILLI ** BigInt(odds.length - 1);
  const value = num / den;
  return value > BigInt(Number.MAX_SAFE_INTEGER) ? Number.MAX_SAFE_INTEGER : Number(value);
}

/** Todas as combinações de k índices entre n, em ordem lexicográfica. */
export function combinations(n: number, k: number): number[][] {
  const out: number[][] = [];
  const cur: number[] = [];
  const go = (start: number) => {
    if (cur.length === k) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i <= n - (k - cur.length); i++) {
      cur.push(i);
      go(i + 1);
      cur.pop();
    }
  };
  if (k >= 1 && k <= n) go(0);
  return out;
}

export function binomial(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - i + 1)) / i;
  return Math.round(r);
}

function assertDistinctEvents(legs: readonly Leg[]) {
  const seen = new Set<string>();
  for (const l of legs) {
    if (seen.has(l.eventId))
      throw new SlipError(
        "SAME_EVENT",
        "duas seleções do mesmo evento não entram na mesma múltipla",
      );
    seen.add(l.eventId);
  }
}

export type Quote = {
  /** Total que sai da carteira. */
  stakeCents: number;
  /** Retorno se tudo der certo (no sistema: todas as combinações ganhando). */
  potentialReturnCents: number;
  /** Odd combinada (múltipla) ou null. */
  oddMilli: number | null;
  /** Número de apostas/linhas. */
  lines: number;
};

export function quoteMultiple(legs: readonly Leg[], stakeCents: number): Quote {
  if (legs.length < 2) throw new SlipError("TOO_FEW", "múltipla precisa de pelo menos 2 seleções");
  if (legs.length > MAX_LEGS) throw new SlipError("TOO_MANY", "seleções demais");
  assertDistinctEvents(legs);
  assertStake(stakeCents);
  const odds = legs.map((l) => l.oddMilli);
  const ret = comboReturnCents(stakeCents, odds);
  if (ret > MAX_RETURN_CENTS) throw new SlipError("RETURN_TOO_HIGH", "retorno acima do limite");
  return { stakeCents, potentialReturnCents: ret, oddMilli: combinedOddMilli(odds), lines: 1 };
}

/** "2/3" → { k: 2, n: 3 }. */
export function parseSystem(spec: string): { k: number; n: number } {
  const m = /^(\d{1,2})\/(\d{1,2})$/.exec(spec);
  if (!m) throw new SlipError("SYSTEM_INVALID", "sistema inválido");
  return { k: Number(m[1]), n: Number(m[2]) };
}

export function quoteSystem(legs: readonly Leg[], k: number, stakePerLineCents: number): Quote {
  const n = legs.length;
  if (n < 3) throw new SlipError("TOO_FEW", "sistema precisa de pelo menos 3 seleções");
  if (n > MAX_SYSTEM_SELECTIONS) throw new SlipError("TOO_MANY", "sistema aceita até 8 seleções");
  if (!Number.isInteger(k) || k < 2 || k >= n)
    throw new SlipError("SYSTEM_INVALID", "escolha combinações de 2 até n−1");
  assertDistinctEvents(legs);
  assertStake(stakePerLineCents);
  const combos = combinations(n, k);
  const total = stakePerLineCents * combos.length;
  if (total > MAX_STAKE_CENTS) throw new SlipError("STAKE_TOO_HIGH", "valor total acima do máximo");
  let ret = 0;
  for (const c of combos)
    ret += comboReturnCents(
      stakePerLineCents,
      c.map((i) => legs[i]!.oddMilli),
    );
  if (ret > MAX_RETURN_CENTS) throw new SlipError("RETURN_TOO_HIGH", "retorno acima do limite");
  return { stakeCents: total, potentialReturnCents: ret, oddMilli: null, lines: combos.length };
}

export function quoteSingle(leg: Leg, stakeCents: number): Quote {
  assertStake(stakeCents);
  const ret = comboReturnCents(stakeCents, [leg.oddMilli]);
  if (ret > MAX_RETURN_CENTS) throw new SlipError("RETURN_TOO_HIGH", "retorno acima do limite");
  return { stakeCents, potentialReturnCents: ret, oddMilli: leg.oddMilli, lines: 1 };
}

/** Nome do sistema: 2 → "Duplas", 3 → "Triplas"... */
export function systemName(k: number): string {
  return (
    ["", "", "Duplas", "Triplas", "Quádruplas", "Quíntuplas", "Sêxtuplas", "Sétuplas"][k] ??
    `${k}-uplas`
  );
}

export type OddsPolicy = "none" | "higher" | "any";

/** Mudou a odd entre ver e apostar: aceita conforme a preferência do apostador. */
export function oddsChangeAccepted(seen: number, current: number, policy: OddsPolicy): boolean {
  if (seen === current) return true;
  if (policy === "any") return true;
  if (policy === "higher") return current > seen;
  return false;
}
