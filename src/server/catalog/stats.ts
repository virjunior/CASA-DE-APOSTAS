/**
 * Estatísticas de competição para as telas (fase 14): tabela, forma e confronto direto. O placar vem do banco quando
 * o evento já foi liquidado; senão, se o relógio diz que acabou, sai da semente (o mesmo resultado que a liquidação
 * vai gravar, D04). Evento de provider sem placar e evento cancelado ficam de fora.
 */
import "server-only";
import { prisma } from "@/server/db/prisma";
import { finalOutcome } from "@/server/domain/events/outcome";
import { eventStatusAt, type SportSlug } from "@/server/domain/events/status";
import {
  BASKETBALL_POINTS,
  FOOTBALL_POINTS,
  headToHead,
  recentForm,
  standings,
  type MatchResult,
  type PointsRule,
} from "@/server/domain/stats/standings";

const TABLE_RULES: Partial<Record<SportSlug, PointsRule>> = {
  futebol: FOOTBALL_POINTS,
  basquete: BASKETBALL_POINTS,
};

async function competitionResults(competitionId: string, now: Date): Promise<MatchResult[]> {
  const rows = await prisma.event.findMany({
    where: {
      competitionId,
      kind: "MATCH",
      startsAt: { lt: now },
      status: { not: "CANCELLED" },
    },
    select: {
      startsAt: true,
      status: true,
      simSeed: true,
      homeScore: true,
      awayScore: true,
      externalIds: true,
      competition: { select: { sport: { select: { slug: true } } } },
      participants: {
        select: { role: true, participantId: true, participant: { select: { rating: true } } },
      },
    },
  });

  const results: MatchResult[] = [];
  for (const e of rows) {
    const home = e.participants.find((p) => p.role === "HOME");
    const away = e.participants.find((p) => p.role === "AWAY");
    if (!home || !away) continue;
    const sportSlug = e.competition.sport.slug as SportSlug;
    let score: [number, number] | null =
      e.homeScore !== null && e.awayScore !== null ? [e.homeScore, e.awayScore] : null;
    if (
      !score &&
      !e.externalIds && // de provider: o placar é o do provider, não o da semente
      sportSlug !== "turfe" &&
      eventStatusAt({ startsAt: e.startsAt, status: e.status, sportSlug }, now) === "FINISHED"
    ) {
      const o = finalOutcome({
        sportSlug,
        simSeed: e.simSeed,
        homeRating: home.participant.rating,
        awayRating: away.participant.rating,
      });
      if (o.kind === "MATCH") score = [o.home, o.away];
    }
    if (!score) continue;
    results.push({
      homeId: home.participantId,
      awayId: away.participantId,
      home: score[0],
      away: score[1],
      startsAt: e.startsAt,
    });
  }
  return results;
}

export type TableView = {
  rows: {
    teamId: string;
    name: string;
    position: number;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    scoredFor: number;
    scoredAgainst: number;
    points: number;
  }[];
  hasDraws: boolean;
};

/** Classificação da liga; null quando a competição não é de pontos corridos (copa, torneio, páreo). */
export async function competitionTable(
  competitionId: string,
  sportSlug: string,
  now: Date,
): Promise<TableView | null> {
  const rule = TABLE_RULES[sportSlug as SportSlug];
  if (!rule) return null;
  // Quem está na tabela: os times inscritos (vêm do seed); copa e torneio não têm inscrição.
  const entrants = await prisma.standing.findMany({
    where: { competitionId },
    select: { participant: { select: { id: true, name: true } } },
  });
  if (entrants.length < 2) return null;
  const teams = entrants.map((s) => s.participant);
  const names = new Map(teams.map((t) => [t.id, t.name]));
  const table = standings(teams, await competitionResults(competitionId, now), rule);
  return {
    rows: table.map((r) => ({ ...r, name: names.get(r.teamId)! })),
    hasDraws: rule.draw > 0 || table.some((r) => r.drawn > 0),
  };
}

export type FormView = { result: "V" | "E" | "D"; label: string }[];

export type MatchStatsView = {
  homeForm: FormView;
  awayForm: FormView;
  h2h: {
    homeWins: number;
    draws: number;
    awayWins: number;
    matches: { homeName: string; awayName: string; home: number; away: number; startsAt: Date }[];
  };
};

/** Forma dos dois lados e confronto direto, dentro da mesma competição. Null se nenhum dos dois jogou ainda. */
export async function matchStats(
  competitionId: string,
  home: { id: string; name: string },
  away: { id: string; name: string },
  now: Date,
  /** Jogo da página: fica fora da conta, para não contar o próprio resultado. */
  startsAt: Date,
): Promise<MatchStatsView | null> {
  const all = (await competitionResults(competitionId, now)).filter(
    (m) => m.startsAt.getTime() < startsAt.getTime(),
  );
  const ids = [...new Set(all.flatMap((m) => [m.homeId, m.awayId]))];
  const names = new Map(
    (
      await prisma.participant.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      })
    ).map((p) => [p.id, p.name]),
  );
  const name = (id: string) => names.get(id) ?? "—";
  const form = (teamId: string): FormView =>
    recentForm(teamId, all).map(({ result, match }) => ({
      result,
      label: `${name(match.homeId)} ${match.home}–${match.away} ${name(match.awayId)}`,
    }));
  const homeForm = form(home.id);
  const awayForm = form(away.id);
  if (!homeForm.length && !awayForm.length) return null;
  const h = headToHead(home.id, away.id, all);
  return {
    homeForm,
    awayForm,
    h2h: {
      homeWins: h.winsA,
      draws: h.draws,
      awayWins: h.winsB,
      matches: h.matches.slice(0, 5).map((m) => ({
        homeName: name(m.homeId),
        awayName: name(m.awayId),
        home: m.home,
        away: m.away,
        startsAt: m.startsAt,
      })),
    },
  };
}
