/**
 * Estatísticas de competição a partir dos resultados: tabela, forma recente e confronto direto. Função pura dos
 * jogos encerrados; o seed usa a mesma tabela que a tela, então nunca divergem.
 */

export type MatchResult = {
  homeId: string;
  awayId: string;
  home: number;
  away: number;
  startsAt: Date;
};

export type PointsRule = { win: number; draw: number; loss: number };
/** Futebol: 3/1/0. Basquete (NBB e afins): 2 por vitória, 1 por derrota, sem empate. */
export const FOOTBALL_POINTS: PointsRule = { win: 3, draw: 1, loss: 0 };
export const BASKETBALL_POINTS: PointsRule = { win: 2, draw: 0, loss: 1 };

export type TableRow = {
  teamId: string;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoredFor: number;
  scoredAgainst: number;
  points: number;
};

/**
 * Classificação. Desempate: pontos, vitórias, saldo, marcados e, por fim, o nome (para a ordem nunca depender da
 * ordem de chegada dos dados).
 */
export function standings(
  teams: readonly { id: string; name: string }[],
  results: readonly MatchResult[],
  rule: PointsRule,
): TableRow[] {
  const rows = new Map(
    teams.map((t) => [
      t.id,
      {
        name: t.name,
        row: {
          teamId: t.id,
          position: 0,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          scoredFor: 0,
          scoredAgainst: 0,
          points: 0,
        },
      },
    ]),
  );
  const add = (teamId: string, gf: number, ga: number) => {
    const entry = rows.get(teamId);
    if (!entry) return; // time de fora da competição (amistoso, convidado): não entra na tabela
    const r = entry.row;
    r.played++;
    r.scoredFor += gf;
    r.scoredAgainst += ga;
    if (gf > ga) {
      r.won++;
      r.points += rule.win;
    } else if (gf === ga) {
      r.drawn++;
      r.points += rule.draw;
    } else {
      r.lost++;
      r.points += rule.loss;
    }
  };
  for (const m of results) {
    add(m.homeId, m.home, m.away);
    add(m.awayId, m.away, m.home);
  }
  return [...rows.values()]
    .sort(
      (x, y) =>
        y.row.points - x.row.points ||
        y.row.won - x.row.won ||
        y.row.scoredFor - y.row.scoredAgainst - (x.row.scoredFor - x.row.scoredAgainst) ||
        y.row.scoredFor - x.row.scoredFor ||
        x.name.localeCompare(y.name, "pt-BR"),
    )
    .map(({ row }, i) => ({ ...row, position: i + 1 }));
}

export type FormLetter = "V" | "E" | "D";

const letter = (gf: number, ga: number): FormLetter => (gf > ga ? "V" : gf === ga ? "E" : "D");

/** Últimos `n` resultados de um time, do mais recente para o mais antigo. */
export function recentForm(
  teamId: string,
  results: readonly MatchResult[],
  n = 5,
): { result: FormLetter; match: MatchResult }[] {
  return results
    .filter((m) => m.homeId === teamId || m.awayId === teamId)
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())
    .slice(0, n)
    .map((m) => ({
      match: m,
      result: m.homeId === teamId ? letter(m.home, m.away) : letter(m.away, m.home),
    }));
}

export type HeadToHead = {
  /** Vitórias de A, empates, vitórias de B (A e B na ordem pedida, não na de mando). */
  winsA: number;
  draws: number;
  winsB: number;
  /** Jogos entre os dois, do mais recente para o mais antigo. */
  matches: MatchResult[];
};

export function headToHead(aId: string, bId: string, results: readonly MatchResult[]): HeadToHead {
  const matches = results
    .filter((m) => (m.homeId === aId && m.awayId === bId) || (m.homeId === bId && m.awayId === aId))
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());
  let winsA = 0;
  let draws = 0;
  let winsB = 0;
  for (const m of matches) {
    const a = m.homeId === aId ? m.home : m.away;
    const b = m.homeId === aId ? m.away : m.home;
    if (a > b) winsA++;
    else if (a < b) winsB++;
    else draws++;
  }
  return { winsA, draws, winsB, matches };
}
