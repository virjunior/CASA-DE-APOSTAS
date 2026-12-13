/**
 * Jogo responsável (fase 12), regras puras.
 *
 * - Limites por janela móvel de 1, 7 ou 30 dias: depósito, perda líquida e valor apostado; mais o tempo de sessão.
 * - Apertar vale na hora; afrouxar (subir, tirar o limite ou encurtar o período) só vale 24 h depois, para a decisão
 *   não ser tomada no calor do jogo.
 * - Autoexclusão não se desfaz antes do fim: pedir de novo só pode estender.
 */
import { formatCredits } from "@/lib/format";

export const PERIOD_DAYS = [1, 7, 30] as const;
export type PeriodDays = (typeof PERIOD_DAYS)[number];
export const EXCLUSION_DAYS = [1, 7, 30, 180] as const;
export const COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** Pausa que encerra a sessão de jogo: tanto tempo sem apostar zera o relógio do limite de sessão. */
export const SESSION_BREAK_MS = 30 * 60 * 1000;

/**
 * Início da sessão de jogo: a aposta mais antiga de uma sequência sem pausas de `SESSION_BREAK_MS`, contando até
 * agora. Medir pela atividade (e não pelo login) impede que sair e entrar de novo zere o relógio.
 * `placedAt` vem da mais nova para a mais velha; null quando a última aposta já ficou para trás da pausa.
 */
export function sessionStart(placedAt: readonly Date[], now: Date): Date | null {
  let start: Date | null = null;
  let edge = now.getTime();
  for (const t of placedAt) {
    if (edge - t.getTime() >= SESSION_BREAK_MS) break;
    start = t;
    edge = t.getTime();
  }
  return start;
}

export type Limits = {
  periodDays: PeriodDays;
  depositLimitCents: number | null;
  lossLimitCents: number | null;
  stakeLimitCents: number | null;
  sessionLimitMin: number | null;
};

export const NO_LIMITS: Limits = {
  periodDays: 7,
  depositLimitCents: null,
  lossLimitCents: null,
  stakeLimitCents: null,
  sessionLimitMin: null,
};

export type AmountKey =
  "depositLimitCents" | "lossLimitCents" | "stakeLimitCents" | "sessionLimitMin";
const AMOUNT_KEYS: AmountKey[] = [
  "depositLimitCents",
  "lossLimitCents",
  "stakeLimitCents",
  "sessionLimitMin",
];

/** Null = sem limite, o mais frouxo possível. */
const looser = (next: number | null, cur: number | null) =>
  next === null ? cur !== null : cur !== null && next > cur;

export type LimitChange = { apply: Limits; pending: Partial<Limits> | null };

/** Separa o que vale agora (o que aperta ou não muda) do que fica para depois do prazo (o que afrouxa). */
export function planLimitChange(current: Limits, requested: Limits): LimitChange {
  const apply: Limits = { ...current };
  const pending: Partial<Limits> = {};
  if (requested.periodDays < current.periodDays) pending.periodDays = requested.periodDays;
  else apply.periodDays = requested.periodDays;
  for (const k of AMOUNT_KEYS) {
    if (looser(requested[k], current[k])) pending[k] = requested[k];
    else apply[k] = requested[k];
  }
  return { apply, pending: Object.keys(pending).length ? pending : null };
}

/** Aplica o pendente quando o prazo venceu. */
export function settlePending(
  current: Limits,
  pending: Partial<Limits> | null,
  pendingFrom: Date | null,
  now: Date,
): { limits: Limits; pending: Partial<Limits> | null; applied: boolean } {
  if (!pending || !pendingFrom || now < pendingFrom)
    return { limits: current, pending, applied: false };
  return { limits: { ...current, ...pending }, pending: null, applied: true };
}

/** Uso na janela, a partir dos lançamentos do extrato (valores com sinal: aposta sai, prêmio entra). */
export type Usage = { depositedCents: number; stakedCents: number; netLossCents: number };

export function usageFromLedger(entries: { type: string; amountCents: number }[]): Usage {
  let depositedCents = 0;
  let stakedCents = 0;
  let net = 0;
  for (const e of entries) {
    // Pix fictício (fase 19) conta igual ao crédito de demonstração.
    if (e.type === "DEPOSIT_DEMO" || e.type === "DEPOSIT_PIX") depositedCents += e.amountCents;
    if (e.type === "STAKE") stakedCents -= e.amountCents;
    if (["STAKE", "PAYOUT", "CASHOUT", "REFUND"].includes(e.type)) net += e.amountCents;
  }
  return { depositedCents, stakedCents, netLossCents: -net };
}

export type Block = {
  code: "SELF_EXCLUDED" | "STAKE_LIMIT" | "LOSS_LIMIT" | "SESSION_LIMIT" | "DEPOSIT_LIMIT";
  message: string;
};

const periodText = (d: PeriodDays) => (d === 1 ? "nas últimas 24 horas" : `nos últimos ${d} dias`);
const left = (limit: number, used: number) => formatCredits(Math.max(0, limit - used));

export function exclusionBlock(until: Date | null, now: Date): Block | null {
  if (!until || until <= now) return null;
  return {
    code: "SELF_EXCLUDED",
    message:
      "Sua conta está em autoexclusão: apostas e créditos ficam bloqueados até o fim do prazo.",
  };
}

/**
 * Pode apostar `stakeCents` agora? A perda conta o pior caso: a aposta inteira perdida somada ao que já se perdeu.
 */
export function checkStake(input: {
  limits: Limits;
  usage: Usage;
  stakeCents: number;
  now: Date;
  sessionStartedAt: Date | null;
  selfExcludedUntil: Date | null;
}): Block | null {
  const { limits: l, usage: u, stakeCents, now } = input;
  const excluded = exclusionBlock(input.selfExcludedUntil, now);
  if (excluded) return excluded;
  if (
    l.sessionLimitMin !== null &&
    input.sessionStartedAt &&
    now.getTime() - input.sessionStartedAt.getTime() >= l.sessionLimitMin * 60_000
  ) {
    return {
      code: "SESSION_LIMIT",
      message: `Você chegou ao seu limite de sessão (${l.sessionLimitMin} min). Faça uma pausa de 30 minutos sem apostar para continuar.`,
    };
  }
  if (l.stakeLimitCents !== null && u.stakedCents + stakeCents > l.stakeLimitCents) {
    return {
      code: "STAKE_LIMIT",
      message: `Essa aposta passa do seu limite de valor apostado ${periodText(l.periodDays)}. Ainda cabem ${left(l.stakeLimitCents, u.stakedCents)} créditos.`,
    };
  }
  if (l.lossLimitCents !== null && u.netLossCents + stakeCents > l.lossLimitCents) {
    return {
      code: "LOSS_LIMIT",
      message: `Se essa aposta perder, você passa do seu limite de perda ${periodText(l.periodDays)}. Ainda cabem ${left(l.lossLimitCents, u.netLossCents)} créditos.`,
    };
  }
  return null;
}

export function checkDeposit(input: {
  limits: Limits;
  usage: Usage;
  amountCents: number;
  now: Date;
  selfExcludedUntil: Date | null;
}): Block | null {
  const excluded = exclusionBlock(input.selfExcludedUntil, input.now);
  if (excluded) return excluded;
  const { limits: l, usage: u } = input;
  if (l.depositLimitCents !== null && u.depositedCents + input.amountCents > l.depositLimitCents) {
    return {
      code: "DEPOSIT_LIMIT",
      message: `Esse valor passa do seu limite de créditos adicionados ${periodText(l.periodDays)}. Ainda cabem ${left(l.depositLimitCents, u.depositedCents)} créditos.`,
    };
  }
  return null;
}

/** Fim da autoexclusão: nunca encurta a que já está valendo. */
export function exclusionUntil(current: Date | null, days: number, now: Date): Date {
  const next = new Date(now.getTime() + days * DAY_MS);
  return current && current > next ? current : next;
}
