/**
 * Catálogo rolante (D35): a grade de um dia de uma competição, para o banco nunca ficar sem jogo.
 * Puro e determinístico: (competição, dia) → mesmas linhas com os mesmos ids. Gravar duas vezes não duplica.
 * Usa os participantes que já existem (os do seed) e os mesmos mercados do seed; o resultado sai da `simSeed`,
 * como em todo evento fictício (D04).
 */
import {
  basketballMarkets,
  footballAdvancedMarkets,
  footballMatchMarkets,
  mmaMethodMarket,
  moneylineMarket,
  raceMarkets,
  runnerRating,
  tennisMarkets,
  type MarketSpec,
} from "@/server/domain/odds/markets";
import { eloWinProbability } from "@/server/domain/odds/models";
import type { SportSlug } from "@/server/domain/events/status";
import { createRng } from "@/server/domain/random/rng";
import type {
  EventParticipantRow,
  EventRow,
  MarketRow,
  RaceRunnerRow,
  SelectionRow,
} from "./catalog";

export type RollParticipant = { id: string; name: string; rating: number };
export type RollCompetition = {
  id: string;
  slug: string;
  sportSlug: SportSlug;
  /** Quem joga nesta competição (times, tenistas, lutadores). No turfe, vazio. */
  pool: RollParticipant[];
};
export type RollRacing = {
  horses: RollParticipant[];
  jockeys: RollParticipant[];
  trainers: RollParticipant[];
};
export type RollRows = {
  events: EventRow[];
  eventParticipants: EventParticipantRow[];
  markets: MarketRow[];
  selections: SelectionRow[];
  raceRunners: RaceRunnerRow[];
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Brasília, sem horário de verão desde 2019: a grade é montada no horário local de quem aposta. */
const BRT_OFFSET = -3 * HOUR;

/** Horários de início (hora local, em minutos desde 0h) por competição do seed. Fora daqui, não rola. */
const SCHEDULE: Record<string, { minutes: number[]; weekday?: number }> = {
  "liga-a": { minutes: [16 * 60, 18 * 60 + 30, 21 * 60] },
  "liga-b": { minutes: [15 * 60, 17 * 60 + 30, 20 * 60] },
  "copa-nacional": { minutes: [19 * 60, 21 * 60 + 30] },
  "taca-continental": { minutes: [19 * 60 + 30, 21 * 60 + 45] },
  "liga-basquete": { minutes: [19 * 60, 21 * 60] },
  "aberto-serra-alta": { minutes: [10 * 60, 12 * 60, 14 * 60, 16 * 60] },
  // Card de luta: só aos sábados, 10 lutas de 35 em 35 minutos a partir das 20h.
  "noite-de-combate-7": {
    minutes: Array.from({ length: 10 }, (_, k) => 20 * 60 + k * 35),
    weekday: 6,
  },
  "superliga-volei": { minutes: [18 * 60, 20 * 60 + 30] },
  "liga-tatica": { minutes: [13 * 60, 17 * 60] },
  // Turfe: 6 páreos de 40 em 40 minutos; o segundo hipódromo começa 20 minutos depois.
  "hipodromo-vale-dourado": { minutes: Array.from({ length: 6 }, (_, p) => 14 * 60 + p * 40) },
  "hipodromo-porto-brisa": { minutes: Array.from({ length: 6 }, (_, p) => 14 * 60 + 20 + p * 40) },
};

export function rollsCompetition(slug: string): boolean {
  return slug in SCHEDULE;
}

/** Dia local ("2026-12-12") de um instante. */
export function localDay(t: Date): string {
  return new Date(t.getTime() + BRT_OFFSET).toISOString().slice(0, 10);
}

/** Início (UTC) do dia local. */
export function localDayStart(day: string): number {
  return Date.parse(`${day}T00:00:00Z`) - BRT_OFFSET;
}

/** Hoje e os próximos `horizonDays` dias locais. */
export function rollDays(now: Date, horizonDays: number): string[] {
  const today = localDayStart(localDay(now));
  return Array.from({ length: horizonDays + 1 }, (_, i) => localDay(new Date(today + i * DAY)));
}

/** FNV-1a de 32 bits: semente estável a partir de texto. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.codePointAt(i)!;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function rollDay(o: {
  comp: RollCompetition;
  day: string;
  now: Date;
  marginBps: number;
  raceMarginBps: number;
  racing?: RollRacing;
}): RollRows {
  const rows: RollRows = {
    events: [],
    eventParticipants: [],
    markets: [],
    selections: [],
    raceRunners: [],
  };
  const plan = SCHEDULE[o.comp.slug];
  if (!plan) return rows;
  const start = localDayStart(o.day);
  if (plan.weekday !== undefined && new Date(start - BRT_OFFSET).getUTCDay() !== plan.weekday)
    return rows;

  const rng = createRng(hash(`${o.comp.id}|${o.day}`));
  const prefix = `r${o.day.replaceAll("-", "")}_${o.comp.id}`;
  const nowMs = o.now.getTime();

  const addMarkets = (eventId: string, specs: MarketSpec[]) =>
    specs.forEach((spec, mi) => {
      const marketId = `${eventId}_m${mi}`;
      rows.markets.push({
        id: marketId,
        eventId,
        type: spec.type,
        lineX100: spec.lineX100,
        marginBps: spec.marginBps,
        sortOrder: mi,
      });
      spec.selections.forEach((s, si) =>
        rows.selections.push({
          id: `${marketId}_s${si}`,
          marketId,
          code: s.code,
          label: s.label,
          oddMilli: s.oddMilli,
          probability: s.probability,
          sortOrder: si,
        }),
      );
    });

  const event = (k: number, startsAt: number, extra: Partial<EventRow> = {}): EventRow => {
    const row: EventRow = {
      id: `${prefix}_${k}`,
      competitionId: o.comp.id,
      kind: "MATCH",
      name: null,
      startsAt: new Date(startsAt),
      status: "SCHEDULED",
      homeScore: null,
      awayScore: null,
      simSeed: rng.int(1, 2_147_483_646),
      ...extra,
    };
    return row;
  };

  if (o.comp.sportSlug === "turfe") {
    if (!o.racing) return rows;
    rollRaces(o.racing, plan.minutes);
    return rows;
  }

  // Pares sem repetir ninguém no dia: embaralha e pega de dois em dois.
  const players = rng.shuffle(o.comp.pool);
  plan.minutes.forEach((minute, k) => {
    const home = players[2 * k];
    const away = players[2 * k + 1];
    const startsAt = start + minute * MINUTE;
    // A semente avança igual para todo jogo, para o horário de "agora" não mudar os jogos seguintes.
    const ev = event(k, startsAt, matchDetails(k));
    if (!home || !away || startsAt <= nowMs) return;
    rows.events.push(ev);
    rows.eventParticipants.push(
      { eventId: ev.id, participantId: home.id, role: "HOME", number: null },
      { eventId: ev.id, participantId: away.id, role: "AWAY", number: null },
    );
    addMarkets(ev.id, matchMarkets(home, away));
  });
  return rows;

  function matchDetails(k: number): Pick<EventRow, "details"> {
    if (o.comp.sportSlug === "tenis") return { details: { court: `Quadra ${(k % 4) + 1}` } };
    if (o.comp.sportSlug === "mma") return { details: { bout: k + 1, rounds: k >= 8 ? 5 : 3 } };
    return {};
  }

  function matchMarkets(home: RollParticipant, away: RollParticipant): MarketSpec[] {
    const m = o.marginBps;
    switch (o.comp.sportSlug) {
      case "futebol":
        return [...footballMatchMarkets(home, away, m), ...footballAdvancedMarkets(home, away, m)];
      case "basquete":
        return basketballMarkets(home, away, m);
      case "tenis":
        return tennisMarkets(home, away, m);
      case "mma": {
        const p = eloWinProbability(home.rating, away.rating);
        return [moneylineMarket(home, away, p, m), mmaMethodMarket(home, away, p, m)];
      }
      case "volei":
        return [moneylineMarket(home, away, eloWinProbability(home.rating, away.rating, 60), m)];
      default:
        return [moneylineMarket(home, away, eloWinProbability(home.rating, away.rating, 0), m)];
    }
  }

  function rollRaces(racing: RollRacing, minutes: number[]) {
    if (!racing.trainers.length) return;
    const horses = rng.shuffle(racing.horses);
    let cursor = 0;
    minutes.forEach((minute, p) => {
      const size = rng.int(8, 12);
      const field = horses.slice(cursor, cursor + size);
      cursor += size;
      const jocks = rng.shuffle(racing.jockeys).slice(0, size);
      const startsAt = start + minute * MINUTE;
      const details = {
        distanceM: rng.pick([1000, 1200, 1400, 1600, 2000, 2400]),
        surface: rng.pick(["Areia", "Grama"]),
        class: `Grupo ${rng.int(1, 4)}`,
      };
      const ev = event(p, startsAt, { kind: "RACE", name: `${p + 1}º páreo`, details });
      const draws = rng.shuffle(field.map((_, i) => i + 1));
      const weights = field.map(() => rng.int(104, 120) * 500);
      const forms = field.map(() => Array.from({ length: 4 }, () => rng.int(1, 9)).join("-"));
      const trainers = field.map(() => rng.pick(racing.trainers));
      if (field.length < size || jocks.length < size || startsAt <= nowMs) return;

      rows.events.push(ev);
      field.forEach((horse, i) => {
        const number = i + 1;
        rows.eventParticipants.push({
          eventId: ev.id,
          participantId: horse.id,
          role: "RUNNER",
          number,
        });
        rows.raceRunners.push({
          id: `${ev.id}_r${number}`,
          eventId: ev.id,
          horseId: horse.id,
          jockeyId: jocks[i]!.id,
          trainerId: trainers[i]!.id,
          number,
          draw: draws[i]!,
          weightGrams: weights[i]!,
          form: forms[i]!,
        });
      });
      const runners = field.map((h, i) => ({
        number: i + 1,
        name: h.name,
        rating: runnerRating(h.rating, jocks[i]!.rating),
      }));
      addMarkets(ev.id, raceMarkets(runners, o.raceMarginBps));
    });
  }
}
