/**
 * Livro por desfecho (fase 18, D45): para cada resultado possível de um mercado, quanto a casa ganha ou perde se
 * ele acontecer. Considera as apostas simples abertas (já sem a parte encerrada por cash out): é o que fica
 * decidido só por este mercado. Múltiplas dependem de outros jogos e aparecem na exposição bruta.
 */
export type BookBet = {
  selectionId: string;
  stakeCents: number;
  potentialReturnCents: number;
  cashedOutBps: number;
};

export type BookOutcome = {
  selectionId: string;
  handleCents: number;
  /** Quanto a casa paga se este resultado sair. */
  payoutCents: number;
  /** Apostado no mercado inteiro − pagamento deste resultado. Negativo = prejuízo. */
  netCents: number;
};

export type Book = { handleCents: number; outcomes: BookOutcome[]; worstNetCents: number };

const remaining = (cents: number, cashedOutBps: number) =>
  Math.floor((cents * (10_000 - cashedOutBps)) / 10_000);

export function bookByOutcome(selectionIds: readonly string[], bets: readonly BookBet[]): Book {
  const handle = new Map(selectionIds.map((id) => [id, 0]));
  const payout = new Map(selectionIds.map((id) => [id, 0]));
  for (const b of bets) {
    if (!handle.has(b.selectionId)) continue;
    handle.set(b.selectionId, handle.get(b.selectionId)! + remaining(b.stakeCents, b.cashedOutBps));
    payout.set(
      b.selectionId,
      payout.get(b.selectionId)! + remaining(b.potentialReturnCents, b.cashedOutBps),
    );
  }
  const total = [...handle.values()].reduce((a, x) => a + x, 0);
  const outcomes = selectionIds.map((id) => ({
    selectionId: id,
    handleCents: handle.get(id)!,
    payoutCents: payout.get(id)!,
    netCents: total - payout.get(id)!,
  }));
  return {
    handleCents: total,
    outcomes,
    worstNetCents: outcomes.length ? Math.min(...outcomes.map((o) => o.netCents)) : 0,
  };
}
