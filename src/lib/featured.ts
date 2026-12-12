/** Campos que a escolha dos destaques olha; `EventCard` do catálogo cabe aqui. */
export type FeaturedCandidate = {
  id: string;
  kind: "MATCH" | "RACE";
  status: string;
  startsAt: Date;
  sport: { slug: string };
  home: { id: string } | null;
  away: { id: string } | null;
  mainMarket: { status: string } | null;
};

/** Alterna os esportes na ordem em que aparecem, mantendo a ordem de cada um. */
function roundRobin<T extends FeaturedCandidate>(list: T[]): T[] {
  const bySport = new Map<string, T[]>();
  for (const e of list) {
    const q = bySport.get(e.sport.slug);
    if (q) q.push(e);
    else bySport.set(e.sport.slug, [e]);
  }
  const queues = [...bySport.values()];
  const out: T[] = [];
  for (let i = 0; out.length < list.length; i++) {
    for (const q of queues) if (q[i]) out.push(q[i]!);
  }
  return out;
}

/**
 * Jogos da faixa de destaques: só confronto (dois lados) com mercado principal que dá para apostar; ao vivo
 * primeiro, e os esportes alternados para a faixa não virar só futebol. A ordem de entrada vale dentro de cada
 * esporte (as listas do catálogo já vêm por horário).
 */
export function pickFeatured<T extends FeaturedCandidate>(events: T[], limit: number): T[] {
  const seen = new Set<string>();
  const ok = events.filter((e) => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    if (e.kind !== "MATCH" || !e.home || !e.away || !e.mainMarket) return false;
    if (e.status === "LIVE")
      return e.mainMarket.status === "OPEN" || e.mainMarket.status === "SUSPENDED";
    return e.status === "SCHEDULED" && e.mainMarket.status === "OPEN";
  });
  const live = ok.filter((e) => e.status === "LIVE");
  const next = ok.filter((e) => e.status !== "LIVE");
  return [...roundRobin(live), ...roundRobin(next)].slice(0, limit);
}
