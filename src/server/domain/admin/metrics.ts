/**
 * Métricas do painel (fase 13), puras. Base de liquidação: só entram apostas resolvidas no período, para a margem
 * real ser comparável à teórica (aposta em aberto ainda não ganhou nem perdeu nada).
 *
 * - Volume (handle): soma das apostas resolvidas.
 * - Pago: tudo o que voltou ao apostador por essas apostas (prêmio, devolução e cash out, inclusive parcial).
 * - GGR: volume − pago. Margem real: GGR / volume. Payout: pago / volume.
 * - Margem teórica: a que as odds embutiam, ponderada pelo valor. Por perna, margem m dá retenção m / (1 + m);
 *   na múltipla as retenções se compõem: 1 − Π(1 − hᵢ).
 */
import { dayKey } from "@/lib/format";

/** Margem do "criar aposta" (D19): odd = 1 / (p × 1,10). */
export const BUILDER_MARGIN_BPS = 1000;

export type SettledBet = {
  kind: "SINGLE" | "MULTIPLE" | "SYSTEM" | "BUILDER";
  stakeCents: number;
  /** Prêmio/devolução gravado na liquidação (no CASHED_OUT, já é o total encerrado). */
  returnCents: number;
  status: "WON" | "LOST" | "VOID" | "CASHED_OUT";
  /** Soma dos cash outs parciais (no CASHED_OUT já está dentro de `returnCents`). */
  cashOutCents: number;
  settledAt: Date;
  sport: string;
  legMarginsBps: number[];
};

export function paidCents(b: SettledBet): number {
  return b.status === "CASHED_OUT" ? b.returnCents : b.returnCents + b.cashOutCents;
}

/** Retenção teórica da aposta, em partes por milhão (ppm), para não perder precisão em inteiros. */
export function theoreticalHoldPpm(b: Pick<SettledBet, "kind" | "legMarginsBps">): number {
  const hold = (bps: number) => bps / (10_000 + bps);
  if (b.kind === "BUILDER") return Math.round(hold(BUILDER_MARGIN_BPS) * 1e6);
  if (!b.legMarginsBps.length) return 0;
  // Sistema: aproximação pela média das pernas (cada linha é uma múltipla menor, então a real fica um pouco acima).
  if (b.kind === "SYSTEM") {
    const avg = b.legMarginsBps.reduce((a, m) => a + hold(m), 0) / b.legMarginsBps.length;
    return Math.round(avg * 1e6);
  }
  const keep = b.legMarginsBps.reduce((a, m) => a * (1 - hold(m)), 1);
  return Math.round((1 - keep) * 1e6);
}

export type Summary = {
  count: number;
  handleCents: number;
  paidCents: number;
  ggrCents: number;
  /** Pontos-base (10000 = 100%); null sem volume. */
  payoutBps: number | null;
  realMarginBps: number | null;
  theoreticalMarginBps: number | null;
};

const ratioBps = (num: number, den: number) => (den > 0 ? Math.round((num * 10_000) / den) : null);

export function summarize(bets: SettledBet[]): Summary {
  let handle = 0;
  let paid = 0;
  let weighted = 0;
  for (const b of bets) {
    handle += b.stakeCents;
    paid += paidCents(b);
    weighted += b.stakeCents * theoreticalHoldPpm(b);
  }
  return {
    count: bets.length,
    handleCents: handle,
    paidCents: paid,
    ggrCents: handle - paid,
    payoutBps: ratioBps(paid, handle),
    realMarginBps: ratioBps(handle - paid, handle),
    theoreticalMarginBps: handle > 0 ? Math.round(weighted / handle / 100) : null,
  };
}

export type DayPoint = { day: string; handleCents: number; ggrCents: number };

/** Série diária (fuso de Brasília) dos últimos `days` dias, incluindo hoje, com dias vazios zerados. */
export function dailySeries(bets: SettledBet[], now: Date, days: number): DayPoint[] {
  const points = new Map<string, DayPoint>();
  for (let i = days - 1; i >= 0; i--) {
    const day = dayKey(new Date(now.getTime() - i * 86_400_000));
    points.set(day, { day, handleCents: 0, ggrCents: 0 });
  }
  for (const b of bets) {
    const p = points.get(dayKey(b.settledAt));
    if (!p) continue;
    p.handleCents += b.stakeCents;
    p.ggrCents += b.stakeCents - paidCents(b);
  }
  return [...points.values()];
}

export function bySport(bets: SettledBet[]): ({ sport: string } & Summary)[] {
  const groups = new Map<string, SettledBet[]>();
  for (const b of bets) groups.set(b.sport, [...(groups.get(b.sport) ?? []), b]);
  return [...groups.entries()]
    .map(([sport, list]) => ({ sport, ...summarize(list) }))
    .sort((a, b) => b.handleCents - a.handleCents);
}

/** Aposta em aberto vista pelo risco: quanto ainda pode sair, e de quais seleções isso depende. */
export type OpenBet = {
  potentialReturnCents: number;
  cashedOutBps: number;
  selectionIds: string[];
};

export function remainingLiabilityCents(b: OpenBet): number {
  return Math.floor((b.potentialReturnCents * (10_000 - b.cashedOutBps)) / 10_000);
}

/** Pagamento possível por seleção: soma do que sai se ela ganhar, de todas as apostas abertas que dependem dela. */
export function exposureBySelection(
  bets: OpenBet[],
): Map<string, { liabilityCents: number; bets: number }> {
  const out = new Map<string, { liabilityCents: number; bets: number }>();
  for (const b of bets) {
    const l = remainingLiabilityCents(b);
    for (const id of new Set(b.selectionIds)) {
      const cur = out.get(id) ?? { liabilityCents: 0, bets: 0 };
      out.set(id, { liabilityCents: cur.liabilityCents + l, bets: cur.bets + 1 });
    }
  }
  return out;
}
