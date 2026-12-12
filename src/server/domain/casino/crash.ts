/**
 * Crash individual (fase 16c, D37): cada aposta tem a sua rodada, sorteada pelo par de sementes do jogador.
 *
 * - O ponto de queda sai de um número do sorteio verificável: `(1 − margem) / (1 − r)`, em centésimos, arredondado
 *   para baixo, entre 1,00× e 1.000×. A chance de a rodada chegar a `m` é `(1 − margem) / m`; por isso, sair em
 *   qualquer alvo devolve em média `1 − margem` do apostado (RTP 99% com a margem padrão de 1%).
 * - O multiplicador sobe com o tempo: `e^(0,00006 × ms)` (2× em ~11,6 s, 10× em ~38 s, 100× em ~77 s).
 * - O relógio é o do servidor. Saque manual vale o multiplicador do instante em que o pedido chega, e só antes da
 *   queda. O saque automático vale quando o alvo é menor ou igual ao ponto de queda.
 *
 * Multiplicadores em centésimos inteiros (150 = 1,50×) e créditos em centavos: nada de float em valor.
 */
export const CRASH_MIN_X100 = 100;
export const CRASH_MAX_X100 = 100_000; // 1.000×
/** Menor alvo de saque automático: 1,01×. */
export const CRASH_MIN_TARGET_X100 = 101;
export const CRASH_GROWTH_PER_MS = 0.00006;
/** Margem padrão (1%), em pontos-base. A da rodada fica gravada nela, para a conferência. */
export const CRASH_EDGE_BPS = 100;

/** Ponto de queda (centésimos) a partir de um número em [0, 1). */
export function crashPointX100(r: number, edgeBps = CRASH_EDGE_BPS): number {
  // r = k / 2³² (4 bytes do HMAC): a conta em inteiros evita o erro de `1 − r` em float.
  const k = Math.floor(r * 2 ** 32);
  const x = Math.floor(((10_000 - edgeBps) * 2 ** 32) / (100 * (2 ** 32 - k)));
  return Math.min(CRASH_MAX_X100, Math.max(CRASH_MIN_X100, x));
}

/** Multiplicador (centésimos) depois de `ms` de voo. */
export function multiplierAtMs(ms: number): number {
  if (ms <= 0) return CRASH_MIN_X100;
  return Math.min(CRASH_MAX_X100, Math.floor(100 * Math.exp(CRASH_GROWTH_PER_MS * ms)));
}

/** Primeiro milissegundo em que o multiplicador chega a `x100`. */
export function msToReach(x100: number): number {
  if (x100 <= CRASH_MIN_X100) return 0;
  let ms = Math.max(0, Math.ceil(Math.log(x100 / 100) / CRASH_GROWTH_PER_MS) - 1);
  // Corrige o arredondamento do float: o resultado precisa bater com `multiplierAtMs`.
  while (multiplierAtMs(ms) < x100) ms++;
  return ms;
}

export const crashPayoutCents = (stakeCents: number, x100: number) =>
  Math.floor((stakeCents * x100) / 100);

export type CrashStatus = "flying" | "cashed" | "crashed";

export type CrashState = {
  stakeCents: number;
  edgeBps: number;
  crashX100: number;
  /** Alvo de saque automático, ou null (só manual). */
  autoX100: number | null;
  startedAtMs: number;
  status: CrashStatus;
  /** Multiplicador do saque (só em "cashed"). */
  cashX100: number | null;
  /** Quando a rodada acabou: o saque ou a queda. */
  endedAtMs: number | null;
};

export function newCrash(input: {
  stakeCents: number;
  autoX100: number | null;
  crashX100: number;
  edgeBps: number;
  nowMs: number;
}): CrashState {
  return advance(
    {
      stakeCents: input.stakeCents,
      edgeBps: input.edgeBps,
      crashX100: input.crashX100,
      autoX100: input.autoX100,
      startedAtMs: input.nowMs,
      status: "flying",
      cashX100: null,
      endedAtMs: null,
    },
    input.nowMs,
  );
}

/** Aplica o que o relógio já decidiu: saque automático atingido ou queda. */
export function advance(s: CrashState, nowMs: number): CrashState {
  if (s.status !== "flying") return s;
  const elapsed = nowMs - s.startedAtMs;
  if (s.autoX100 !== null && s.autoX100 <= s.crashX100) {
    const at = msToReach(s.autoX100);
    if (elapsed >= at)
      return { ...s, status: "cashed", cashX100: s.autoX100, endedAtMs: s.startedAtMs + at };
  }
  const crashAt = msToReach(s.crashX100);
  if (elapsed >= crashAt) return { ...s, status: "crashed", endedAtMs: s.startedAtMs + crashAt };
  return s;
}

/** Saque manual no instante `nowMs`. Se a rodada já tinha acabado, devolve o fim dela. */
export function cashOut(s: CrashState, nowMs: number): CrashState {
  const next = advance(s, nowMs);
  if (next.status !== "flying") return next;
  return {
    ...next,
    status: "cashed",
    cashX100: multiplierAtMs(nowMs - s.startedAtMs),
    endedAtMs: nowMs,
  };
}

export const crashPayout = (s: CrashState) =>
  s.status === "cashed" ? crashPayoutCents(s.stakeCents, s.cashX100!) : 0;

/** Quando o servidor precisa olhar de novo: o próximo saque automático ou a queda. */
export function nextEventAtMs(s: CrashState): number | null {
  if (s.status !== "flying") return null;
  const crashAt = s.startedAtMs + msToReach(s.crashX100);
  if (s.autoX100 !== null && s.autoX100 <= s.crashX100)
    return Math.min(crashAt, s.startedAtMs + msToReach(s.autoX100));
  return crashAt;
}

export type CrashView = Omit<CrashState, "crashX100"> & {
  /** Só aparece quando a rodada acaba. */
  crashX100: number | null;
  /** Milissegundos de voo no momento da resposta, para a tela acertar o relógio dela. */
  elapsedMs: number;
  payoutCents: number;
};

/** O que sai do servidor: o ponto de queda fica escondido enquanto a rodada voa. */
export function crashView(s: CrashState, nowMs: number): CrashView {
  const done = s.status !== "flying";
  return {
    ...s,
    crashX100: done ? s.crashX100 : null,
    elapsedMs: Math.max(0, (done ? s.endedAtMs! : nowMs) - s.startedAtMs),
    payoutCents: crashPayout(s),
  };
}

export const formatX100 = (x100: number) => `${(x100 / 100).toFixed(2).replace(".", ",")}×`;
