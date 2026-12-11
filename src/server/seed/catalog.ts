/**
 * Catálogo fictício e determinístico: mesma semente + mesmo "agora" → mesmas linhas, com os mesmos ids.
 * Puro (sem Prisma): o prisma/seed.ts só grava o que sai daqui. Times, atletas e cavalos são inventados (D12).
 */
import {
  basketballExpectedTotal,
  basketballMarkets,
  footballAdvancedMarkets,
  footballMatchMarkets,
  mmaMethodMarket,
  moneylineMarket,
  raceMarkets,
  runnerRating,
  tennisMarkets,
  type MarketSpec,
  type Side,
} from "@/server/domain/odds/markets";
import { eloWinProbability, footballExpectedGoals } from "@/server/domain/odds/models";
import { DURATION_MIN, type SportSlug } from "@/server/domain/events/status";
import { createRng, type Rng } from "@/server/domain/random/rng";
import {
  BASKETBALL,
  ESPORTS,
  FIRST_NAMES,
  FOOTBALL_A,
  FOOTBALL_B,
  FOOTBALL_FOREIGN,
  HORSE_FIRST,
  HORSE_SECOND,
  LAST_NAMES,
  RACECOURSES,
  VOLLEYBALL,
  shortCode,
} from "./names";

// ── Linhas (espelham os models do Prisma; o domínio não importa o client) ──

type SportKind = "TEAM" | "INDIVIDUAL" | "RACING";
type ParticipantKind = "TEAM" | "PLAYER" | "FIGHTER" | "HORSE" | "JOCKEY" | "TRAINER";
type EventStatus = "SCHEDULED" | "LIVE" | "FINISHED";

export type SportRow = {
  id: string;
  slug: string;
  name: string;
  kind: SportKind;
  sortOrder: number;
};
export type CompetitionRow = {
  id: string;
  sportId: string;
  slug: string;
  name: string;
  country: string | null;
  tier: number;
};
export type ParticipantRow = {
  id: string;
  sportId: string;
  kind: ParticipantKind;
  name: string;
  shortName: string | null;
  country: string | null;
  rating: number;
};
export type EventRow = {
  id: string;
  competitionId: string;
  kind: "MATCH" | "RACE";
  name: string | null;
  startsAt: Date;
  status: EventStatus;
  homeScore: number | null;
  awayScore: number | null;
  /** Sem `null`: o Prisma pede DbNull para JSON nulo; ausente vira NULL do mesmo jeito. */
  details?: Record<string, string | number>;
  simSeed: number;
};
export type EventParticipantRow = {
  eventId: string;
  participantId: string;
  role: "HOME" | "AWAY" | "RUNNER";
  number: number | null;
};
export type MarketRow = {
  id: string;
  eventId: string;
  type: MarketSpec["type"];
  lineX100: number | null;
  marginBps: number;
  sortOrder: number;
};
export type SelectionRow = {
  id: string;
  marketId: string;
  code: string;
  label: string;
  oddMilli: number;
  probability: number;
  sortOrder: number;
};
export type StandingRow = {
  id: string;
  competitionId: string;
  participantId: string;
  season: string;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoredFor: number;
  scoredAgainst: number;
  points: number;
};
export type RaceRunnerRow = {
  id: string;
  eventId: string;
  horseId: string;
  jockeyId: string;
  trainerId: string;
  number: number;
  draw: number;
  weightGrams: number;
  form: string;
};
export type SettingRow = { key: string; value: number };

export type Catalog = {
  sports: SportRow[];
  competitions: CompetitionRow[];
  participants: ParticipantRow[];
  events: EventRow[];
  eventParticipants: EventParticipantRow[];
  markets: MarketRow[];
  selections: SelectionRow[];
  standings: StandingRow[];
  raceRunners: RaceRunnerRow[];
  settings: SettingRow[];
};

export const HOUSE_MARGIN_BPS = 600;
export const RACE_MARGIN_BPS = 1500;
export const SEASON = "2026";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Quanto dura um evento, para decidir se está ao vivo ou encerrado: ver domain/events/status.ts.

// ── Construtor ──

export function buildCatalog({ seed, now }: { seed: number; now: Date }): Catalog {
  const rng = createRng(seed);
  // Base redonda (hora cheia): os horários ficam "de grade", e o mesmo agora dá o mesmo catálogo.
  const base = Math.floor(now.getTime() / HOUR) * HOUR;
  const nowMs = now.getTime();

  const c: Catalog = {
    sports: [],
    competitions: [],
    participants: [],
    events: [],
    eventParticipants: [],
    markets: [],
    selections: [],
    standings: [],
    raceRunners: [],
    settings: [
      { key: "houseMarginBps", value: HOUSE_MARGIN_BPS },
      { key: "raceMarginBps", value: RACE_MARGIN_BPS },
    ],
  };

  const counters = new Map<string, number>();
  const id = (prefix: string) => {
    const n = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, n);
    return `${prefix}_${n.toString().padStart(4, "0")}`;
  };

  const sportIds = {} as Record<SportSlug, string>;
  const sport = (slug: SportSlug, name: string, kind: SportKind) => {
    const row: SportRow = { id: `sp_${slug}`, slug, name, kind, sortOrder: c.sports.length };
    c.sports.push(row);
    sportIds[slug] = row.id;
  };
  sport("futebol", "Futebol", "TEAM");
  sport("basquete", "Basquete", "TEAM");
  sport("tenis", "Tênis", "INDIVIDUAL");
  sport("mma", "MMA", "INDIVIDUAL");
  sport("volei", "Vôlei", "TEAM");
  sport("esports", "eSports", "TEAM");
  sport("turfe", "Turfe", "RACING");

  const competition = (
    sportSlug: SportSlug,
    slug: string,
    name: string,
    country: string | null,
    tier = 1,
  ) => {
    const row: CompetitionRow = {
      id: `co_${sportSlug}_${slug}`,
      sportId: sportIds[sportSlug],
      slug,
      name,
      country,
      tier,
    };
    c.competitions.push(row);
    return row.id;
  };

  const participant = (
    sportSlug: SportSlug,
    kind: ParticipantKind,
    name: string,
    rating: number,
    country: string | null,
    short: string | null = kind === "TEAM" ? shortCode(name) : null,
  ): ParticipantRow => {
    const row: ParticipantRow = {
      id: id(`pa_${sportSlug}`),
      sportId: sportIds[sportSlug],
      kind,
      name,
      shortName: short,
      country,
      rating,
    };
    c.participants.push(row);
    return row;
  };

  const statusAt = (sportSlug: SportSlug, startsAt: number): EventStatus =>
    startsAt > nowMs
      ? "SCHEDULED"
      : nowMs < startsAt + DURATION_MIN[sportSlug] * MINUTE
        ? "LIVE"
        : "FINISHED";

  const addMarkets = (eventId: string, specs: MarketSpec[]) => {
    specs.forEach((spec, mi) => {
      const marketId = id("mk");
      c.markets.push({
        id: marketId,
        eventId,
        type: spec.type,
        lineX100: spec.lineX100,
        marginBps: spec.marginBps,
        sortOrder: mi,
      });
      spec.selections.forEach((s, si) =>
        c.selections.push({
          id: id("se"),
          marketId,
          code: s.code,
          label: s.label,
          oddMilli: s.oddMilli,
          probability: s.probability,
          sortOrder: si,
        }),
      );
    });
  };

  /** Partida entre dois lados. Encerrada → placar via `score`; senão → mercados via `markets`. */
  const match = (o: {
    sportSlug: SportSlug;
    competitionId: string;
    home: ParticipantRow;
    away: ParticipantRow;
    startsAt: number;
    details?: Record<string, string | number>;
    score: () => [number, number];
    markets: (home: Side & { id: string }, away: Side & { id: string }) => MarketSpec[];
  }) => {
    const status = statusAt(o.sportSlug, o.startsAt);
    const [homeScore, awayScore] = status === "FINISHED" ? o.score() : [null, null];
    const eventId = id("ev");
    c.events.push({
      id: eventId,
      competitionId: o.competitionId,
      kind: "MATCH",
      name: null,
      startsAt: new Date(o.startsAt),
      status,
      homeScore,
      awayScore,
      ...(o.details && { details: o.details }),
      simSeed: rng.int(1, 2_147_483_646),
    });
    c.eventParticipants.push(
      { eventId, participantId: o.home.id, role: "HOME", number: null },
      { eventId, participantId: o.away.id, role: "AWAY", number: null },
    );
    if (status !== "FINISHED") addMarkets(eventId, o.markets(o.home, o.away));
    return { eventId, status, homeScore, awayScore };
  };

  const people = personNames(rng);

  buildFootball();
  buildBasketball();
  buildTennis();
  buildMma();
  buildSimpleLeague("volei", "superliga-volei", "Superliga de Vôlei", VOLLEYBALL, 60);
  buildSimpleLeague("esports", "liga-tatica", "Liga Tática", ESPORTS, 0);
  buildRacing();

  return c;

  // ── Esportes ──

  function buildFootball() {
    const ligaA = competition("futebol", "liga-a", "Liga Nacional A", "BR", 1);
    const ligaB = competition("futebol", "liga-b", "Liga Nacional B", "BR", 2);
    const copa = competition("futebol", "copa-nacional", "Copa Nacional", "BR", 1);
    const taca = competition("futebol", "taca-continental", "Taça Continental", null, 1);

    const teamsA = FOOTBALL_A.map((n, i) =>
      participant("futebol", "TEAM", n, 1840 - i * 15 + rng.int(-20, 20), "BR"),
    );
    const teamsB = FOOTBALL_B.map((n, i) =>
      participant("futebol", "TEAM", n, 1600 - i * 12 + rng.int(-20, 20), "BR"),
    );
    const foreign = FOOTBALL_FOREIGN.map((t) =>
      participant("futebol", "TEAM", t.name, rng.int(1580, 1800), t.country),
    );

    const markets = (h: Side & { id: string }, a: Side & { id: string }) => [
      ...footballMatchMarkets(h, a, HOUSE_MARGIN_BPS),
      ...footballAdvancedMarkets(h, a, HOUSE_MARGIN_BPS),
    ];
    const score = (h: ParticipantRow, a: ParticipantRow) => () => {
      const xg = footballExpectedGoals(h.rating, a.rating);
      return [rng.poisson(xg.home), rng.poisson(xg.away)] as [number, number];
    };

    // Ligas: rodadas semanais. A rodada "atual" tem jogos de ontem a depois de amanhã, inclusive ao vivo.
    const league = (
      compId: string,
      teams: ParticipantRow[],
      playedRounds: number,
      offsetH: number,
    ) => {
      const rounds = roundRobin(teams.length);
      const results: { home: ParticipantRow; away: ParticipantRow; hs: number; as: number }[] = [];
      for (let r = 0; r <= playedRounds + 1; r++) {
        const weekStart = base + (r - playedRounds) * 7 * DAY;
        rounds[r]!.forEach(([hi, ai], k) => {
          const home = teams[hi]!;
          const away = teams[ai]!;
          // Espalha os jogos da rodada: 10 jogos de 3 em 3 horas, a partir de ~1 dia antes do "agora".
          const startsAt = weekStart - DAY + offsetH * HOUR + k * 3 * HOUR - 30 * MINUTE;
          const m = match({
            sportSlug: "futebol",
            competitionId: compId,
            home,
            away,
            startsAt,
            details: { round: r + 1 },
            score: score(home, away),
            markets,
          });
          if (m.status === "FINISHED")
            results.push({ home, away, hs: m.homeScore!, as: m.awayScore! });
        });
      }
      pushStandings(compId, teams, results, { win: 3, draw: 1 });
    };
    league(ligaA, teamsA, 12, 0);
    league(ligaB, teamsB, 10, 2);

    // Copa: oitavas com times das duas ligas, nos próximos dias.
    const copaTeams = rng.shuffle([...teamsA.slice(0, 10), ...teamsB.slice(0, 6)]);
    for (let k = 0; k < 8; k++) {
      const home = copaTeams[2 * k]!;
      const away = copaTeams[2 * k + 1]!;
      match({
        sportSlug: "futebol",
        competitionId: copa,
        home,
        away,
        startsAt: base + 2 * DAY + 19 * HOUR + (k % 4) * 2 * HOUR + Math.floor(k / 4) * DAY,
        details: { stage: "Oitavas de final" },
        score: score(home, away),
        markets,
      });
    }

    // Taça: 8 brasileiros x 8 estrangeiros, jogo de ida na semana que vem.
    const tacaBr = teamsA.slice(0, 8);
    const tacaForeign = rng.shuffle(foreign);
    for (let k = 0; k < 8; k++) {
      const [home, away] =
        k % 2 === 0 ? [tacaBr[k]!, tacaForeign[k]!] : [tacaForeign[k]!, tacaBr[k]!];
      match({
        sportSlug: "futebol",
        competitionId: taca,
        home,
        away,
        startsAt: base + 5 * DAY + 21 * HOUR + (k % 2) * 2 * HOUR + Math.floor(k / 2) * DAY,
        details: { stage: "Oitavas de final (ida)" },
        score: score(home, away),
        markets,
      });
    }
  }

  function buildBasketball() {
    const comp = competition("basquete", "liga-basquete", "Liga Nacional de Basquete", "BR");
    const teams = BASKETBALL.map((n) =>
      participant("basquete", "TEAM", n, rng.int(1380, 1680), "BR"),
    );
    const rounds = roundRobin(teams.length);
    const results: { home: ParticipantRow; away: ParticipantRow; hs: number; as: number }[] = [];
    const playedRounds = 8;
    for (let r = 0; r <= playedRounds + 1; r++) {
      rounds[r]!.forEach(([hi, ai], k) => {
        const home = teams[hi]!;
        const away = teams[ai]!;
        const m = match({
          sportSlug: "basquete",
          competitionId: comp,
          home,
          away,
          startsAt: base + (r - playedRounds) * 3 * DAY - 2 * HOUR + k * 2 * HOUR,
          details: { round: r + 1 },
          score: () => {
            const mean = basketballExpectedTotal(home, away);
            const edge = (eloWinProbability(home.rating, away.rating, 70) - 0.5) * 24;
            let hs = Math.round(rng.normal(mean / 2 + edge / 2, 9));
            let as = Math.round(rng.normal(mean / 2 - edge / 2, 9));
            if (hs === as) {
              // prorrogação
              if (rng.next() < 0.5) hs += rng.int(2, 9);
              else as += rng.int(2, 9);
            }
            return [hs, as];
          },
          markets: (h, a) => basketballMarkets(h, a, HOUSE_MARGIN_BPS),
        });
        if (m.status === "FINISHED")
          results.push({ home, away, hs: m.homeScore!, as: m.awayScore! });
      });
    }
    pushStandings(comp, teams, results, { win: 2, draw: 0, loss: 1 });
  }

  function buildTennis() {
    const comp = competition("tenis", "aberto-serra-alta", "Aberto de Serra Alta", "BR");
    const players = Array.from({ length: 32 }, (_, i) => {
      const name = people.next();
      return participant(
        "tenis",
        "PLAYER",
        name,
        1900 - i * 12 + rng.int(-25, 25),
        rng.pick(COUNTRIES),
        initials(name),
      );
    });
    // Chave de 32: cabeça 1 contra o 32, 2 contra o 31... Primeira rodada de hoje a amanhã.
    for (let k = 0; k < 16; k++) {
      const a = players[k]!;
      const b = players[31 - k]!;
      match({
        sportSlug: "tenis",
        competitionId: comp,
        home: a,
        away: b,
        startsAt: base - 3 * HOUR + k * 90 * MINUTE,
        details: { round: "1ª rodada", court: `Quadra ${(k % 4) + 1}` },
        score: () => {
          const aWins = rng.next() < eloWinProbability(a.rating, b.rating);
          const loserSets = rng.next() < 0.35 ? 1 : 0;
          return aWins ? [2, loserSets] : [loserSets, 2];
        },
        markets: (h, aw) => tennisMarkets(h, aw, HOUSE_MARGIN_BPS),
      });
    }
  }

  function buildMma() {
    const comp = competition("mma", "noite-de-combate-7", "Noite de Combate 7", "BR");
    const fighters = Array.from({ length: 20 }, () =>
      participant("mma", "FIGHTER", people.next(), rng.int(1400, 1750), rng.pick(COUNTRIES), null),
    );
    const card = base + 3 * DAY + 20 * HOUR;
    for (let k = 0; k < 10; k++) {
      const red = fighters[2 * k]!;
      const blue = fighters[2 * k + 1]!;
      match({
        sportSlug: "mma",
        competitionId: comp,
        home: red,
        away: blue,
        startsAt: card + k * 35 * MINUTE,
        details: { bout: k + 1, rounds: k >= 8 ? 5 : 3 },
        score: () => (rng.next() < 0.5 ? [1, 0] : [0, 1]),
        markets: (h, a) => {
          const p = eloWinProbability(h.rating, a.rating);
          return [
            moneylineMarket(h, a, p, HOUSE_MARGIN_BPS),
            mmaMethodMarket(h, a, p, HOUSE_MARGIN_BPS),
          ];
        },
      });
    }
  }

  /** Vôlei e eSports: liga curta, só vencedor por enquanto. */
  function buildSimpleLeague(
    sportSlug: "volei" | "esports",
    slug: string,
    name: string,
    names: readonly string[],
    homeAdv: number,
  ) {
    const comp = competition(sportSlug, slug, name, sportSlug === "volei" ? "BR" : null);
    const teams = names.map((n) => participant(sportSlug, "TEAM", n, rng.int(1400, 1700), "BR"));
    const rounds = roundRobin(teams.length);
    for (let r = 0; r < 2; r++) {
      rounds[r]!.forEach(([hi, ai], k) => {
        const home = teams[hi]!;
        const away = teams[ai]!;
        match({
          sportSlug,
          competitionId: comp,
          home,
          away,
          startsAt: base + r * 2 * DAY + 4 * HOUR + k * 2 * HOUR,
          details: { round: r + 1 },
          score: () => [0, 0],
          markets: (h, a) => [
            moneylineMarket(h, a, eloWinProbability(h.rating, a.rating, homeAdv), HOUSE_MARGIN_BPS),
          ],
        });
      });
    }
  }

  function buildRacing() {
    const horseNames = rng.shuffle(
      HORSE_FIRST.flatMap((a) => HORSE_SECOND.map((b) => `${a} ${b}`)),
    );
    const horses = horseNames
      .slice(0, 150)
      .map((n) => participant("turfe", "HORSE", n, rng.int(1350, 1750), "BR", null));
    const jockeys = Array.from({ length: 18 }, () =>
      participant("turfe", "JOCKEY", people.next(), rng.int(1450, 1600), "BR", null),
    );
    const trainers = Array.from({ length: 10 }, () =>
      participant("turfe", "TRAINER", people.next(), 1500, "BR", null),
    );

    let horseCursor = 0;
    RACECOURSES.forEach((course, ci) => {
      const comp = competition("turfe", course.slug, course.name, "BR");
      for (let p = 0; p < 6; p++) {
        const size = rng.int(8, 12);
        const field = horses.slice(horseCursor, horseCursor + size);
        horseCursor += size;
        if (field.length < size) throw new Error("faltam cavalos para os páreos");
        const jocks = rng.shuffle(jockeys).slice(0, size);
        const startsAt = base + 1 * HOUR + ci * 20 * MINUTE + p * 40 * MINUTE;
        const surface = rng.pick(["Areia", "Grama"] as const);
        const eventId = id("ev");
        c.events.push({
          id: eventId,
          competitionId: comp,
          kind: "RACE",
          name: `${p + 1}º páreo`,
          startsAt: new Date(startsAt),
          status: statusAt("turfe", startsAt),
          homeScore: null,
          awayScore: null,
          details: {
            distanceM: rng.pick([1000, 1200, 1400, 1600, 2000, 2400]),
            surface,
            class: `Grupo ${rng.int(1, 4)}`,
          },
          simSeed: rng.int(1, 2_147_483_646),
        });
        const draws = rng.shuffle(field.map((_, i) => i + 1));
        field.forEach((horse, i) => {
          const number = i + 1;
          c.eventParticipants.push({ eventId, participantId: horse.id, role: "RUNNER", number });
          c.raceRunners.push({
            id: id("rr"),
            eventId,
            horseId: horse.id,
            jockeyId: jocks[i]!.id,
            trainerId: rng.pick(trainers).id,
            number,
            draw: draws[i]!,
            weightGrams: rng.int(104, 120) * 500, // 52 a 60 kg, de meio em meio quilo
            form: Array.from({ length: 4 }, () => rng.int(1, 9)).join("-"),
          });
        });
        // Rating do conjunto: cavalo pesa mais, jóquei ajusta.
        const runners = field.map((h, i) => ({
          number: i + 1,
          name: h.name,
          rating: runnerRating(h.rating, jocks[i]!.rating),
        }));
        addMarkets(eventId, raceMarkets(runners, RACE_MARGIN_BPS));
      }
    });
  }

  // ── Classificação ──

  function pushStandings(
    competitionId: string,
    teams: ParticipantRow[],
    results: { home: ParticipantRow; away: ParticipantRow; hs: number; as: number }[],
    pts: { win: number; draw: number; loss?: number },
  ) {
    const table = new Map(
      teams.map((t) => [
        t.id,
        { team: t, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 },
      ]),
    );
    const add = (teamId: string, gf: number, ga: number) => {
      const row = table.get(teamId)!;
      row.played++;
      row.gf += gf;
      row.ga += ga;
      if (gf > ga) {
        row.won++;
        row.points += pts.win;
      } else if (gf === ga) {
        row.drawn++;
        row.points += pts.draw;
      } else {
        row.lost++;
        row.points += pts.loss ?? 0;
      }
    };
    for (const r of results) {
      add(r.home.id, r.hs, r.as);
      add(r.away.id, r.as, r.hs);
    }
    [...table.values()]
      .sort(
        (x, y) =>
          y.points - x.points ||
          y.won - x.won ||
          y.gf - y.ga - (x.gf - x.ga) ||
          y.gf - x.gf ||
          x.team.name.localeCompare(y.team.name, "pt-BR"),
      )
      .forEach((row, i) =>
        c.standings.push({
          id: id("st"),
          competitionId,
          participantId: row.team.id,
          season: SEASON,
          position: i + 1,
          played: row.played,
          won: row.won,
          drawn: row.drawn,
          lost: row.lost,
          scoredFor: row.gf,
          scoredAgainst: row.ga,
          points: row.points,
        }),
      );
  }
}

// ── Utilitários ──

const COUNTRIES = ["BR", "AR", "UY", "CL", "PT", "ES", "FR", "IT", "US", "DE"] as const;

/** Turno e returno pelo método do círculo: cada rodada é uma lista de [mandante, visitante]. */
export function roundRobin(n: number): [number, number][][] {
  if (n % 2 !== 0) throw new Error("roundRobin espera número par de times");
  const idx = Array.from({ length: n }, (_, i) => i);
  const firstLeg: [number, number][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const round: [number, number][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = idx[i]!;
      const b = idx[n - 1 - i]!;
      round.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
    }
    firstLeg.push(round);
    idx.splice(1, 0, idx.pop()!); // gira todos menos o primeiro
  }
  return [
    ...firstLeg,
    ...firstLeg.map((round) => round.map(([a, b]) => [b, a] as [number, number])),
  ];
}

/** Nomes de pessoa sem repetição (nome + sobrenome), na ordem da semente. */
function personNames(rng: Rng) {
  const pool = rng.shuffle(FIRST_NAMES.flatMap((f) => LAST_NAMES.map((l) => `${f} ${l}`)));
  let i = 0;
  return {
    next: () => {
      const name = pool[i++];
      if (!name) throw new Error("acabaram os nomes de pessoa");
      return name;
    },
  };
}

/** "Helena Prado" → "H. Prado". */
function initials(name: string): string {
  const [first, ...rest] = name.split(" ");
  return `${first![0]}. ${rest.join(" ")}`;
}
