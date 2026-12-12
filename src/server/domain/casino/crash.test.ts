import { describe, expect, it } from "vitest";
import {
  advance,
  cashOut,
  CRASH_MAX_X100,
  crashPayout,
  crashPointX100,
  crashView,
  msToReach,
  multiplierAtMs,
  newCrash,
  nextEventAtMs,
} from "./crash";
import { fairCrashPoint } from "./draws";

const base = { stakeCents: 1000, edgeBps: 100, nowMs: 1_000_000 };

describe("crash: ponto de queda", () => {
  it("fica entre 1,00× e 1.000× e segue a fórmula nos extremos", () => {
    expect(crashPointX100(0)).toBe(100); // 0,99 / 1 → 0,99 → piso 1,00
    expect(crashPointX100(0.5)).toBe(198);
    expect(crashPointX100(0.75)).toBe(396);
    expect(crashPointX100(1 - 2 ** -32 * 99)).toBe(CRASH_MAX_X100); // 0,99 × 2³² / 99 > 1.000×
    expect(crashPointX100(1 - 2 ** -32)).toBe(CRASH_MAX_X100);
    expect(crashPointX100(0.5, 0)).toBe(200);
  });

  it("é o mesmo para as mesmas sementes", () => {
    expect(fairCrashPoint("srv", "cli", 7)).toBe(fairCrashPoint("srv", "cli", 7));
    expect(fairCrashPoint("srv", "cli", 7)).not.toBe(fairCrashPoint("srv", "cli", 8));
  });

  it("chance de chegar a m é 0,99/m (contagem exata numa grade de 1 milhão)", () => {
    const N = 1_000_000;
    for (const m of [101, 200, 1000, 10000]) {
      let reach = 0;
      for (let i = 0; i < N; i++) if (crashPointX100((i + 0.5) / N) >= m) reach++;
      expect(reach / N).toBeCloseTo((0.99 * 100) / m, 3);
    }
  });

  it("RTP de ~99% em qualquer alvo, com as sementes de verdade (200 mil rodadas)", () => {
    const rounds = 200_000;
    for (const target of [150, 200, 500]) {
      let paid = 0;
      for (let n = 0; n < rounds; n++)
        if (fairCrashPoint("rtp-server", "rtp-client", n) >= target) paid += target;
      const rtp = paid / (rounds * 100);
      expect(rtp).toBeGreaterThan(0.97);
      expect(rtp).toBeLessThan(1.01);
    }
  });
});

describe("crash: relógio", () => {
  it("começa em 1,00× e chega a 2× perto de 11,6 s", () => {
    expect(multiplierAtMs(0)).toBe(100);
    expect(multiplierAtMs(11_552)).toBe(199);
    expect(multiplierAtMs(11_553)).toBe(200);
  });

  it("msToReach é o primeiro instante do multiplicador", () => {
    for (const x of [101, 150, 200, 777, 1000, 54321, CRASH_MAX_X100]) {
      const ms = msToReach(x);
      expect(multiplierAtMs(ms)).toBeGreaterThanOrEqual(x);
      expect(multiplierAtMs(ms - 1)).toBeLessThan(x);
    }
  });
});

describe("crash: rodada", () => {
  it("queda em 1,00× acaba na hora, sem prêmio", () => {
    const s = newCrash({ ...base, autoX100: null, crashX100: 100 });
    expect(s.status).toBe("crashed");
    expect(crashPayout(s)).toBe(0);
  });

  it("saque manual antes da queda paga o multiplicador do instante", () => {
    const s = newCrash({ ...base, autoX100: null, crashX100: 300 });
    const out = cashOut(s, base.nowMs + msToReach(200));
    expect(out.status).toBe("cashed");
    expect(out.cashX100).toBe(200);
    expect(crashPayout(out)).toBe(2000);
  });

  it("saque manual depois da queda perde", () => {
    const s = newCrash({ ...base, autoX100: null, crashX100: 300 });
    const out = cashOut(s, base.nowMs + msToReach(300));
    expect(out.status).toBe("crashed");
    expect(out.endedAtMs).toBe(base.nowMs + msToReach(300));
  });

  it("saque automático vale quando o alvo é menor ou igual à queda", () => {
    const s = newCrash({ ...base, autoX100: 250, crashX100: 250 });
    expect(advance(s, base.nowMs + msToReach(250) - 1).status).toBe("flying");
    const done = advance(s, base.nowMs + 60_000);
    expect(done.status).toBe("cashed");
    expect(crashPayout(done)).toBe(2500);
    const lost = advance(newCrash({ ...base, autoX100: 251, crashX100: 250 }), base.nowMs + 60_000);
    expect(lost.status).toBe("crashed");
  });

  it("a tela não vê a queda enquanto voa, e o próximo evento é o menor dos dois", () => {
    const s = newCrash({ ...base, autoX100: 150, crashX100: 400 });
    const v = crashView(s, base.nowMs + 1000);
    expect(v.crashX100).toBeNull();
    expect(v.elapsedMs).toBe(1000);
    expect(nextEventAtMs(s)).toBe(base.nowMs + msToReach(150));
    expect(crashView(advance(s, base.nowMs + 90_000), base.nowMs + 90_000).crashX100).toBe(400);
  });
});
