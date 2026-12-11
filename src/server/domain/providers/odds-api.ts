/**
 * Leitura dos dados de providers externos, em TypeScript puro (sem rede nem banco), para testar com respostas gravadas.
 *
 * The Odds API v4 (`/v4/sports/{sport}/odds`): várias casas por jogo. Tiramos a margem de cada uma (método power),
 * fazemos a média das probabilidades e aplicamos a NOSSA margem depois: o site nunca mostra a odd nem o nome de
 * outra casa (regra do domínio: nada que imite casa real).
 */
import { removeMargin } from "@/server/domain/odds/margin";
import { footballMarkets, footballExpectedGoals } from "@/server/domain/odds/models";

export type OddsApiOutcome = { name: string; price: number; point?: number };
export type OddsApiEvent = {
  id: string;
  sport_key: string;
  sport_title?: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers?: {
    key: string;
    markets?: { key: string; outcomes?: OddsApiOutcome[] }[];
  }[];
};

const toMilli = (price: number) => Math.round(price * 1000);

function average(rows: number[][]): number[] | null {
  if (!rows.length) return null;
  const sum = rows[0]!.map((_, i) => rows.reduce((s, r) => s + r[i]!, 0));
  const total = sum.reduce((a, b) => a + b, 0);
  return sum.map((x) => x / total);
}

/** Probabilidades justas de casa/empate/fora, média das casas; `null` se nenhuma casa tem o 1X2 completo. */
export function consensusMatchResult(
  ev: OddsApiEvent,
): { home: number; draw: number; away: number; books: number } | null {
  const rows: number[][] = [];
  for (const b of ev.bookmakers ?? []) {
    const outcomes = b.markets?.find((m) => m.key === "h2h")?.outcomes ?? [];
    const price = (name: string) => outcomes.find((o) => o.name === name)?.price;
    const odds = [price(ev.home_team), price("Draw"), price(ev.away_team)];
    if (odds.some((o) => typeof o !== "number" || !(o > 1.001))) continue;
    rows.push(
      removeMargin(
        odds.map((o) => toMilli(o!)),
        "power",
      ).probs,
    );
  }
  const avg = average(rows);
  return avg ? { home: avg[0]!, draw: avg[1]!, away: avg[2]!, books: rows.length } : null;
}

/** P(mais de `lineX100`/100 gols), média das casas que têm essa linha. */
export function consensusOver(ev: OddsApiEvent, lineX100: number): number | null {
  const rows: number[][] = [];
  for (const b of ev.bookmakers ?? []) {
    const outcomes = b.markets?.find((m) => m.key === "totals")?.outcomes ?? [];
    const at = (name: string) =>
      outcomes.find((o) => o.name === name && Math.round((o.point ?? NaN) * 100) === lineX100)
        ?.price;
    const odds = [at("Over"), at("Under")];
    if (odds.some((o) => typeof o !== "number" || !(o > 1.001))) continue;
    rows.push(
      removeMargin(
        odds.map((o) => toMilli(o!)),
        "power",
      ).probs,
    );
  }
  return average(rows)?.[0] ?? null;
}

/**
 * Ratings (Elo) que reproduzem a chance de vitória da casa menos a do visitante do mercado. O motor de odds usa
 * esses ratings para os mercados que o provider não traz (dupla chance, ambos marcam, criar aposta).
 */
export function fitFootballRatings(pHome: number, pAway: number): { home: number; away: number } {
  const target = pHome - pAway;
  const edge = (diff: number) => {
    const xg = footballExpectedGoals(1500 + diff / 2, 1500 - diff / 2);
    const p = footballMarkets(xg.home, xg.away);
    return p.home - p.away;
  };
  let lo = -1600;
  let hi = 1600;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (edge(mid) < target) lo = mid;
    else hi = mid;
  }
  const diff = Math.round((lo + hi) / 2);
  return { home: 1500 + Math.round(diff / 2), away: 1500 - (diff - Math.round(diff / 2)) };
}

/** Nome de time comparável entre providers: sem acento, sem sufixos de clube, em minúsculas. */
export function normalizeTeam(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(
      (w) => w && !["fc", "sc", "ec", "cf", "afc", "ac", "club", "clube", "de", "the"].includes(w),
    )
    .join(" ");
}

/** Mesmo time em dois providers: nomes normalizados iguais, ou um contido no outro ("Man United" × "Manchester United" não casa — aceitável). */
export function sameTeam(a: string, b: string): boolean {
  const x = normalizeTeam(a);
  const y = normalizeTeam(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
}

// ── API-Football v3 (`/fixtures?date=`): só o resultado oficial, para liquidar os jogos reais. ──

export type ApiFootballFixture = {
  fixture: { id: number; date: string; status: { short: string } };
  teams: { home: { name: string }; away: { name: string } };
  goals: { home: number | null; away: number | null };
  score?: { fulltime?: { home: number | null; away: number | null } };
};

export type FixtureResult =
  { kind: "FINAL"; home: number; away: number } | { kind: "VOID" } | { kind: "PENDING" };

/** Encerrados contam pelo tempo normal (90 min + acréscimos), como as apostas de resultado. */
const FINAL = new Set(["FT", "AET", "PEN"]);
const VOID = new Set(["PST", "CANC", "ABD", "AWD", "WO"]);

export function fixtureResult(f: ApiFootballFixture): FixtureResult {
  const st = f.fixture.status.short;
  if (VOID.has(st)) return { kind: "VOID" };
  if (!FINAL.has(st)) return { kind: "PENDING" };
  const ft = f.score?.fulltime;
  const home = ft?.home ?? f.goals.home;
  const away = ft?.away ?? f.goals.away;
  return home === null || away === null || home === undefined || away === undefined
    ? { kind: "PENDING" }
    : { kind: "FINAL", home, away };
}

/** Acha o jogo do provider de resultados que é o mesmo do provider de odds (times + horário até 3 h de diferença). */
export function matchFixture(
  ev: { startsAt: Date; home: string; away: string },
  fixtures: readonly ApiFootballFixture[],
): ApiFootballFixture | null {
  return (
    fixtures.find(
      (f) =>
        Math.abs(new Date(f.fixture.date).getTime() - ev.startsAt.getTime()) <= 3 * 3_600_000 &&
        sameTeam(f.teams.home.name, ev.home) &&
        sameTeam(f.teams.away.name, ev.away),
    ) ?? null
  );
}
