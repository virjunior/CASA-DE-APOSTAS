import { describe, expect, it } from "vitest";
import {
  checkDeposit,
  checkStake,
  DAY_MS,
  exclusionUntil,
  NO_LIMITS,
  planLimitChange,
  sessionStart,
  settlePending,
  usageFromLedger,
  type Limits,
} from "./limits";

const now = new Date("2026-12-11T12:00:00Z");
const base: Limits = { ...NO_LIMITS, lossLimitCents: 10_000, stakeLimitCents: 50_000 };
const zero = { depositedCents: 0, stakedCents: 0, netLossCents: 0 };

describe("planLimitChange", () => {
  it("apertar vale na hora", () => {
    const r = planLimitChange(base, { ...base, lossLimitCents: 5_000, depositLimitCents: 1_000 });
    expect(r.apply.lossLimitCents).toBe(5_000);
    expect(r.apply.depositLimitCents).toBe(1_000);
    expect(r.pending).toBeNull();
  });

  it("subir, tirar o limite ou encurtar o período fica pendente", () => {
    const r = planLimitChange(base, {
      ...base,
      periodDays: 1,
      lossLimitCents: 20_000,
      stakeLimitCents: null,
    });
    expect(r.apply).toEqual(base);
    expect(r.pending).toEqual({ periodDays: 1, lossLimitCents: 20_000, stakeLimitCents: null });
  });

  it("mudança mista separa o que aperta do que afrouxa", () => {
    const r = planLimitChange(base, { ...base, periodDays: 30, lossLimitCents: 99_000 });
    expect(r.apply.periodDays).toBe(30);
    expect(r.apply.lossLimitCents).toBe(10_000);
    expect(r.pending).toEqual({ lossLimitCents: 99_000 });
  });
});

describe("settlePending", () => {
  it("só aplica depois do prazo", () => {
    const from = new Date(now.getTime() + 1000);
    expect(settlePending(base, { lossLimitCents: 1 }, from, now).applied).toBe(false);
    const r = settlePending(base, { lossLimitCents: 1 }, from, new Date(from.getTime() + 1));
    expect(r).toMatchObject({ applied: true, pending: null });
    expect(r.limits.lossLimitCents).toBe(1);
  });
});

describe("usageFromLedger", () => {
  it("soma apostado, perda líquida e depósitos", () => {
    const u = usageFromLedger([
      { type: "DEPOSIT_DEMO", amountCents: 100_000 },
      { type: "STAKE", amountCents: -3_000 },
      { type: "STAKE", amountCents: -2_000 },
      { type: "PAYOUT", amountCents: 4_000 },
      { type: "ADJUST", amountCents: 50 },
    ]);
    expect(u).toEqual({ depositedCents: 100_000, stakedCents: 5_000, netLossCents: 1_000 });
  });
});

describe("checkStake", () => {
  const ok = { limits: base, usage: zero, now, sessionStartedAt: now, selfExcludedUntil: null };

  it("deixa passar dentro dos limites, inclusive no valor exato", () => {
    expect(checkStake({ ...ok, stakeCents: 10_000 })).toBeNull();
  });

  it("perda conta o pior caso", () => {
    const b = checkStake({ ...ok, usage: { ...zero, netLossCents: 8_000 }, stakeCents: 2_001 });
    expect(b?.code).toBe("LOSS_LIMIT");
    expect(b?.message).toContain("20,00");
  });

  it("lucro no período abre espaço na perda", () => {
    expect(
      checkStake({ ...ok, usage: { ...zero, netLossCents: -5_000 }, stakeCents: 15_000 }),
    ).toBeNull();
  });

  it("valor apostado", () => {
    const b = checkStake({ ...ok, usage: { ...zero, stakedCents: 49_000 }, stakeCents: 1_001 });
    expect(b?.code).toBe("STAKE_LIMIT");
  });

  it("sessão vencida", () => {
    const limits = { ...base, sessionLimitMin: 30 };
    const started = new Date(now.getTime() - 30 * 60_000);
    expect(checkStake({ ...ok, limits, sessionStartedAt: started, stakeCents: 1 })?.code).toBe(
      "SESSION_LIMIT",
    );
    const fresh = new Date(now.getTime() - 29 * 60_000);
    expect(checkStake({ ...ok, limits, sessionStartedAt: fresh, stakeCents: 1 })).toBeNull();
  });

  it("autoexclusão vem antes de tudo", () => {
    const until = new Date(now.getTime() + 1);
    expect(checkStake({ ...ok, selfExcludedUntil: until, stakeCents: 1 })?.code).toBe(
      "SELF_EXCLUDED",
    );
    expect(checkStake({ ...ok, selfExcludedUntil: now, stakeCents: 1 })).toBeNull();
  });
});

describe("checkDeposit", () => {
  it("respeita o limite de créditos adicionados", () => {
    const limits = { ...base, depositLimitCents: 50_000 };
    const args = { limits, now, selfExcludedUntil: null };
    expect(
      checkDeposit({ ...args, usage: { ...zero, depositedCents: 40_000 }, amountCents: 10_000 }),
    ).toBeNull();
    expect(
      checkDeposit({ ...args, usage: { ...zero, depositedCents: 40_000 }, amountCents: 10_001 })
        ?.code,
    ).toBe("DEPOSIT_LIMIT");
  });
});

describe("exclusionUntil", () => {
  it("estende, nunca encurta", () => {
    const long = new Date(now.getTime() + 30 * DAY_MS);
    expect(exclusionUntil(long, 1, now)).toBe(long);
    expect(exclusionUntil(null, 7, now).getTime()).toBe(now.getTime() + 7 * DAY_MS);
  });
});

describe("sessionStart", () => {
  const ago = (min: number) => new Date(now.getTime() - min * 60_000);

  it("sem aposta recente, não há sessão em curso", () => {
    expect(sessionStart([], now)).toBeNull();
    expect(sessionStart([ago(30)], now)).toBeNull();
  });

  it("encadeia apostas com intervalos menores que a pausa", () => {
    expect(sessionStart([ago(5), ago(30), ago(55)], now)).toEqual(ago(55));
  });

  it("uma pausa de 30 min corta a sequência", () => {
    expect(sessionStart([ago(5), ago(20), ago(50), ago(60)], now)).toEqual(ago(20));
  });
});
