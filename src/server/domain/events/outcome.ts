/**
 * Resultado final de um evento, função pura da semente do evento (D04, D16). O placar sai primeiro; o simulador ao
 * vivo (fase 7) distribui os lances no tempo a partir dele, então o que se vê ao vivo termina neste resultado.
 */
import { eloWinProbability, footballExpectedGoals } from "@/server/domain/odds/models";
import { basketballExpectedTotal } from "@/server/domain/odds/markets";
import { createRng } from "@/server/domain/random/rng";
import type { SportSlug } from "./status";

export type MatchOutcome = { kind: "MATCH"; home: number; away: number };
/** Números dos corredores na ordem de chegada (só quem correu). */
export type RaceOutcome = { kind: "RACE"; order: number[] };
export type Outcome = MatchOutcome | RaceOutcome;

export type MatchInput = {
  sportSlug: Exclude<SportSlug, "turfe">;
  simSeed: number;
  homeRating: number;
  awayRating: number;
};
export type RaceInput = {
  sportSlug: "turfe";
  simSeed: number;
  runners: { number: number; rating: number }[];
};

/** Vantagem de mando (pontos Elo), a mesma que o seed usa para as odds. */
export const HOME_ADVANTAGE: Record<Exclude<SportSlug, "turfe">, number> = {
  futebol: 60,
  basquete: 70,
  tenis: 0,
  mma: 0,
  volei: 60,
  esports: 0,
};

export function finalOutcome(input: MatchInput | RaceInput): Outcome {
  const rng = createRng(input.simSeed);

  if (input.sportSlug === "turfe") {
    // Plackett-Luce: sorteia o 1º pela força, depois o 2º entre os que sobraram, e assim por diante.
    const left = input.runners.map((r) => ({ n: r.number, w: 10 ** ((r.rating - 1500) / 400) }));
    const order: number[] = [];
    while (left.length) {
      const total = left.reduce((a, r) => a + r.w, 0);
      let x = rng.next() * total;
      let i = 0;
      while (i < left.length - 1 && x >= left[i]!.w) x -= left[i++]!.w;
      order.push(left.splice(i, 1)[0]!.n);
    }
    return { kind: "RACE", order };
  }

  const { homeRating: h, awayRating: a } = input;
  const homeWins = () =>
    rng.next() <
    eloWinProbability(h, a, HOME_ADVANTAGE[input.sportSlug as keyof typeof HOME_ADVANTAGE]);
  const match = (home: number, away: number): MatchOutcome => ({ kind: "MATCH", home, away });

  switch (input.sportSlug) {
    case "futebol": {
      const xg = footballExpectedGoals(h, a);
      return match(rng.poisson(xg.home), rng.poisson(xg.away));
    }
    case "basquete": {
      const mean = basketballExpectedTotal({ name: "", rating: h }, { name: "", rating: a });
      const edge = (eloWinProbability(h, a, HOME_ADVANTAGE.basquete) - 0.5) * 24;
      let hs = Math.max(40, Math.round(rng.normal(mean / 2 + edge / 2, 9)));
      let as = Math.max(40, Math.round(rng.normal(mean / 2 - edge / 2, 9)));
      if (hs === as) {
        // prorrogação
        if (rng.next() < 0.5) hs += rng.int(2, 9);
        else as += rng.int(2, 9);
      }
      return match(hs, as);
    }
    case "tenis": {
      // Melhor de 3 sets.
      const loser = rng.next() < 0.35 ? 1 : 0;
      return homeWins() ? match(2, loser) : match(loser, 2);
    }
    case "volei": {
      // Melhor de 5 sets.
      const loser = rng.int(0, 2);
      return homeWins() ? match(3, loser) : match(loser, 3);
    }
    case "esports": {
      // Melhor de 3 mapas.
      const loser = rng.int(0, 1);
      return homeWins() ? match(2, loser) : match(loser, 2);
    }
    case "mma":
      return homeWins() ? match(1, 0) : match(0, 1);
  }
}
