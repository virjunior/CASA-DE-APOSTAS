import { describe, expect, it } from "vitest";
import {
  cashOutValueCents,
  partialCashOut,
  remainingReturnCents,
  type CashOutBet,
  type CashOutLeg,
} from "./cashout";

const leg = (
  oddMilli: number,
  currentOddMilli: number | null,
  result: CashOutLeg["result"] = "PENDING",
  marginBps = 0,
) => ({
  oddMilli,
  currentOddMilli,
  result,
  marginBps,
});
const single = (l: CashOutLeg, stakeCents = 1000, cashedOutBps = 0): CashOutBet => ({
  kind: "SINGLE",
  systemSpec: null,
  stakeCents,
  cashedOutBps,
  legs: [l],
});

describe("valor de cash out", () => {
  it("odd igual à da aposta devolve o valor apostado", () => {
    expect(cashOutValueCents(single(leg(2000, 2000)))).toBe(1000);
  });

  it("odd caiu (aposta mais provável) paga mais; subiu paga menos", () => {
    // 10,00 a 2,00; odd agora 1,25 → 10 × 2 / 1,25 = 16,00
    expect(cashOutValueCents(single(leg(2000, 1250)))).toBe(1600);
    // odd agora 4,00 → 5,00
    expect(cashOutValueCents(single(leg(2000, 4000)))).toBe(500);
  });

  it("nunca paga mais que o retorno potencial menos a margem embutida na odd atual", () => {
    // odd atual mínima (1,01): 10 × 3 / 1,01 = 29,70 < 30,00
    expect(cashOutValueCents(single(leg(3000, 1010)))).toBe(2970);
  });

  it("arredonda para baixo", () => {
    // 10 × 2,10 / 1,30 = 16,1538…
    expect(cashOutValueCents(single(leg(2100, 1300)))).toBe(1615);
  });

  it("múltipla: pernas ganhas entram pela odd, pendentes pela razão", () => {
    const bet: CashOutBet = {
      kind: "MULTIPLE",
      systemSpec: null,
      stakeCents: 1000,
      cashedOutBps: 0,
      legs: [leg(2000, null, "WIN"), leg(1500, 1200)],
    };
    // 10 × 2 × 1,5 / 1,2 = 25,00
    expect(cashOutValueCents(bet)).toBe(2500);
  });

  it("múltipla com perna devolvida conta 1; meia vitória pela metade", () => {
    const bet: CashOutBet = {
      kind: "MULTIPLE",
      systemSpec: null,
      stakeCents: 1000,
      cashedOutBps: 0,
      legs: [leg(1900, null, "VOID"), leg(1800, null, "HALF_WIN"), leg(2000, 2000)],
    };
    // 10 × 1 × (1 + 1,8)/2 × 1 = 14,00
    expect(cashOutValueCents(bet)).toBe(1400);
  });

  it("sem cash out: perna perdida, mercado suspenso, nada pendente", () => {
    const lost: CashOutBet = {
      kind: "MULTIPLE",
      systemSpec: null,
      stakeCents: 1000,
      cashedOutBps: 0,
      legs: [leg(2000, null, "LOSE"), leg(2000, 2000)],
    };
    expect(cashOutValueCents(lost)).toBeNull();
    expect(cashOutValueCents(single(leg(2000, null)))).toBeNull();
    expect(cashOutValueCents(single(leg(2000, null, "WIN")))).toBeNull();
  });

  it("sistema: soma das linhas, inclusive com uma perna perdida", () => {
    const bet: CashOutBet = {
      kind: "SYSTEM",
      systemSpec: "2/3",
      stakeCents: 3000, // 10,00 por linha
      cashedOutBps: 0,
      legs: [leg(2000, null, "LOSE"), leg(2000, 2000), leg(2000, 2000)],
    };
    // Linhas com a perdida valem 0; a linha (2,3) vale 10 × 1 × 1 = 10,00
    expect(cashOutValueCents(bet)).toBe(1000);
  });
});

describe("cash out parcial", () => {
  it("metade agora, resto depois: soma igual ao total", () => {
    const bet = single(leg(2000, 1250));
    const half = partialCashOut(bet, 5000)!;
    expect(half).toEqual({ amountCents: 800, cashedOutBps: 5000, full: false });
    const rest = partialCashOut({ ...bet, cashedOutBps: half.cashedOutBps }, 10_000)!;
    expect(rest).toEqual({ amountCents: 800, cashedOutBps: 10_000, full: true });
  });

  it("um quarto do que resta depois de metade = 12,5% da aposta", () => {
    const r = partialCashOut(single(leg(2000, 2000), 1000, 5000), 2500)!;
    expect(r.cashedOutBps).toBe(6250);
    expect(r.amountCents).toBe(125);
  });

  it("liquidação paga só a parte que ficou", () => {
    expect(remainingReturnCents(2000, 5000)).toBe(1000);
    expect(remainingReturnCents(2001, 6250)).toBe(750);
    expect(remainingReturnCents(2000, 0)).toBe(2000);
  });

  it("fração inválida ou valor irrisório é recusado", () => {
    expect(partialCashOut(single(leg(2000, 2000)), 0)).toBeNull();
    expect(partialCashOut(single(leg(2000, 2000)), 12_000)).toBeNull();
    expect(partialCashOut(single(leg(2000, 2000), 30), 2500)).toBeNull(); // 0,07
  });
});

describe("cash out com margem e frações (revisão da fase 16)", () => {
  it("com a odd parada, a margem do mercado fica com a casa", () => {
    // 10,00 a 2,00, odd ainda 2,00, margem 6%: 1000 × 10000 / 10600 = 943.
    expect(cashOutValueCents(single(leg(2000, 2000, "PENDING", 600)))).toBe(943);
  });

  it("recusa fração fora das da tela", () => {
    expect(partialCashOut(single(leg(2000, 1500)), 1)).toBeNull();
    expect(partialCashOut(single(leg(2000, 1500)), 3_000)).toBeNull();
  });

  it("nunca paga sem encerrar uma parte", () => {
    // Sobram 3 bps: 25% disso arredonda para 0 bps encerrado, então não há pagamento.
    expect(partialCashOut(single(leg(2000, 1001), 10_000_000, 9_997), 2_500)).toBeNull();
  });

  it("o pagamento é proporcional ao que de fato foi encerrado", () => {
    const bet = single(leg(2000, 1000 + 1), 100_000, 4_375); // restam 5625 bps
    const value = cashOutValueCents(bet)!;
    const r = partialCashOut(bet, 2_500)!;
    expect(r.cashedOutBps).toBe(4_375 + 1_406);
    expect(r.amountCents).toBe(Math.floor((value * 1_406) / 5_625));
  });
});
