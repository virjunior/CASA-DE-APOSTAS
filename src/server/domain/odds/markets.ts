/**
 * Construtores de mercado: de participantes (com rating) a mercados com odds prontas.
 * Puros: usados pelo seed, pelo simulador ao vivo e como fallback dos providers.
 */
import { EXOTIC_MARGIN_BPS } from "./exotic";
import { formatLine } from "@/lib/format";
import { applyMargin, applyMarginEach } from "./margin";
import {
  anytimeScorerProbability,
  asianProbabilities,
  balancedAsianLine,
  CARDS_LINE,
  CARDS_MEAN,
  CORNERS_LINE,
  CORNERS_MEAN,
  correctScoreProbabilities,
  MMA_METHOD_LABEL,
  MMA_METHOD_SHARE,
  MMA_METHODS,
  OTHER_SCORE,
  poissonOver,
  scoreGrid,
  squadFor,
} from "./advanced";
import {
  eloWinProbability,
  footballExpectedGoals,
  footballMarkets as footballProbabilities,
  harvillePlace,
  raceWinProbabilities,
  tennisBestOfThree,
  totalOverProbability,
} from "./models";

/** Espelha o enum MarketType do Prisma (o domínio não depende do Prisma). */
export type MarketTypeCode =
  | "MATCH_RESULT"
  | "MONEYLINE"
  | "DOUBLE_CHANCE"
  | "TOTALS"
  | "BTTS"
  | "ASIAN_HANDICAP"
  | "CORRECT_SCORE"
  | "CORNERS_TOTAL"
  | "CARDS_TOTAL"
  | "PLAYER_TO_SCORE"
  | "METHOD_OF_VICTORY"
  | "RACE_WIN"
  | "RACE_PLACE"
  | "RACE_EXACTA"
  | "RACE_TRIFECTA";

export type SelectionSpec = { code: string; label: string; probability: number; oddMilli: number };
export type MarketSpec = {
  type: MarketTypeCode;
  /** Linha ×100. No placê, quantas colocações pagam ×100 (300 = os 3 primeiros). */
  lineX100: number | null;
  marginBps: number;
  selections: SelectionSpec[];
};
export type Side = { name: string; rating: number };

function exclusive(
  type: MarketTypeCode,
  lineX100: number | null,
  marginBps: number,
  sels: { code: string; label: string; probability: number }[],
): MarketSpec {
  const odds = applyMargin(
    sels.map((s) => s.probability),
    marginBps,
  );
  return {
    type,
    lineX100,
    marginBps,
    selections: sels.map((s, i) => ({ ...s, oddMilli: odds[i]! })),
  };
}

function overUnder(
  lineX100: number,
  over: number,
  marginBps: number,
  unit = "",
  type: MarketTypeCode = "TOTALS",
): MarketSpec {
  const line = formatLine(lineX100);
  return exclusive(type, lineX100, marginBps, [
    { code: "OVER", label: `Mais de ${line}${unit}`, probability: over },
    { code: "UNDER", label: `Menos de ${line}${unit}`, probability: 1 - over },
  ]);
}

export function moneylineMarket(
  home: Side,
  away: Side,
  homeWin: number,
  marginBps: number,
): MarketSpec {
  return exclusive("MONEYLINE", null, marginBps, [
    { code: "HOME", label: home.name, probability: homeWin },
    { code: "AWAY", label: away.name, probability: 1 - homeWin },
  ]);
}

export function footballMatchMarkets(home: Side, away: Side, marginBps: number): MarketSpec[] {
  const xg = footballExpectedGoals(home.rating, away.rating);
  const p = footballProbabilities(xg.home, xg.away);

  const dcSels = [
    { code: "1X", label: `${home.name} ou empate`, probability: p.homeOrDraw },
    { code: "12", label: `${home.name} ou ${away.name}`, probability: p.homeOrAway },
    { code: "X2", label: `Empate ou ${away.name}`, probability: p.drawOrAway },
  ];
  const dcOdds = applyMarginEach(
    dcSels.map((s) => s.probability),
    marginBps,
  );

  return [
    exclusive("MATCH_RESULT", null, marginBps, [
      { code: "HOME", label: home.name, probability: p.home },
      { code: "DRAW", label: "Empate", probability: p.draw },
      { code: "AWAY", label: away.name, probability: p.away },
    ]),
    {
      type: "DOUBLE_CHANCE",
      lineX100: null,
      marginBps,
      selections: dcSels.map((s, i) => ({ ...s, oddMilli: dcOdds[i]! })),
    },
    ...([150, 250, 350] as const).map((line) => overUnder(line, p.over[line]!, marginBps)),
    exclusive("BTTS", null, marginBps, [
      { code: "YES", label: "Sim", probability: p.bttsYes },
      { code: "NO", label: "Não", probability: p.bttsNo },
    ]),
  ];
}

/** Linha asiática com sinal ("−0,25", "+1"); 0 vira "0". */
export function signedLine(lineX100: number): string {
  if (lineX100 === 0) return "0";
  return `${lineX100 > 0 ? "+" : "−"}${formatLine(Math.abs(lineX100))}`;
}

/** Mercados avançados do futebol: handicap asiático, placar exato, escanteios, cartões e artilheiros. */
export function footballAdvancedMarkets(
  home: Side & { id: string },
  away: Side & { id: string },
  marginBps: number,
): MarketSpec[] {
  const xg = footballExpectedGoals(home.rating, away.rating);
  const grid = scoreGrid(xg.home, xg.away);

  const line = balancedAsianLine(grid);
  const ah = asianProbabilities(grid, line);
  const cs = correctScoreProbabilities(grid);

  const scorers = [
    ...squadFor(home.id).map((s) => ({ ...s, team: home, lambda: xg.home })),
    ...squadFor(away.id).map((s) => ({ ...s, team: away, lambda: xg.away })),
  ];
  const scorerProbs = scorers.map((s) => anytimeScorerProbability(s.lambda, s.share));
  const scorerOdds = applyMarginEach(scorerProbs, marginBps);

  return [
    exclusive("ASIAN_HANDICAP", line, marginBps, [
      { code: "HOME", label: `${home.name} ${signedLine(line)}`, probability: ah.home },
      { code: "AWAY", label: `${away.name} ${signedLine(-line)}`, probability: ah.away },
    ]),
    exclusive(
      "CORRECT_SCORE",
      null,
      marginBps,
      Object.entries(cs).map(([code, probability]) => ({
        code,
        label: code === OTHER_SCORE ? "Outro placar" : code.replace("-", " – "),
        probability,
      })),
    ),
    overUnder(
      CORNERS_LINE,
      poissonOver(CORNERS_MEAN, CORNERS_LINE),
      marginBps,
      " escanteios",
      "CORNERS_TOTAL",
    ),
    overUnder(
      CARDS_LINE,
      poissonOver(CARDS_MEAN, CARDS_LINE),
      marginBps,
      " cartões",
      "CARDS_TOTAL",
    ),
    {
      type: "PLAYER_TO_SCORE",
      lineX100: null,
      marginBps,
      selections: scorers.map((s, i) => ({
        code: s.code,
        label: `${s.name} (${s.team.name})`,
        probability: scorerProbs[i]!,
        oddMilli: scorerOdds[i]!,
      })),
    },
  ];
}

/** Método de vitória no MMA: quem vence × como (nocaute, finalização, decisão). */
export function mmaMethodMarket(
  home: Side,
  away: Side,
  homeWin: number,
  marginBps: number,
): MarketSpec {
  return exclusive(
    "METHOD_OF_VICTORY",
    null,
    marginBps,
    [home, away].flatMap((side, i) =>
      MMA_METHODS.map((m) => ({
        code: `${i === 0 ? "HOME" : "AWAY"}:${m}`,
        label: `${side.name} por ${MMA_METHOD_LABEL[m]}`,
        probability: (i === 0 ? homeWin : 1 - homeWin) * MMA_METHOD_SHARE[m],
      })),
    ),
  );
}

const BASKETBALL_HOME_ELO = 70;
const BASKETBALL_TOTAL_SD = 14;

/** Média de pontos somados: ~162 entre times medianos, sobe com a força dos dois. */
export function basketballExpectedTotal(home: Side, away: Side): number {
  return 162 + (home.rating + away.rating - 3000) / 25;
}

export function basketballMarkets(home: Side, away: Side, marginBps: number): MarketSpec[] {
  const mean = basketballExpectedTotal(home, away);
  const line = Math.floor(mean) * 100 + 50;
  return [
    moneylineMarket(
      home,
      away,
      eloWinProbability(home.rating, away.rating, BASKETBALL_HOME_ELO),
      marginBps,
    ),
    overUnder(line, totalOverProbability(mean, BASKETBALL_TOTAL_SD, line), marginBps, " pontos"),
  ];
}

export function tennisMarkets(a: Side, b: Side, marginBps: number): MarketSpec[] {
  const pa = eloWinProbability(a.rating, b.rating);
  return [
    moneylineMarket(a, b, pa, marginBps),
    overUnder(250, tennisBestOfThree(pa).threeSets, marginBps, " sets"),
  ];
}

export type RunnerSide = { number: number; name: string; rating: number };

/** Força do conjunto no páreo: o cavalo pesa mais, o jóquei ajusta (±1/3 do que ele foge de 1500). */
export function runnerRating(horseRating: number, jockeyRating: number | null): number {
  return horseRating + Math.round(((jockeyRating ?? 1500) - 1500) / 3);
}

export function raceMarkets(runners: readonly RunnerSide[], marginBps: number): MarketSpec[] {
  const win = raceWinProbabilities(runners.map((r) => r.rating));
  const places = runners.length >= 8 ? 3 : 2;
  const place = harvillePlace(win, places);
  const placeOdds = applyMarginEach(place, marginBps);
  const label = (r: RunnerSide) => `${r.number}. ${r.name}`;

  return [
    exclusive(
      "RACE_WIN",
      null,
      marginBps,
      runners.map((r, i) => ({
        code: `RUNNER:${r.number}`,
        label: label(r),
        probability: win[i]!,
      })),
    ),
    {
      type: "RACE_PLACE",
      lineX100: places * 100,
      marginBps,
      selections: runners.map((r, i) => ({
        code: `RUNNER:${r.number}`,
        label: label(r),
        probability: place[i]!,
        oddMilli: placeOdds[i]!,
      })),
    },
    // Exata e trifeta: as seleções nascem quando alguém monta a combinação (D21).
    { type: "RACE_EXACTA", lineX100: null, marginBps: EXOTIC_MARGIN_BPS, selections: [] },
    { type: "RACE_TRIFECTA", lineX100: null, marginBps: EXOTIC_MARGIN_BPS, selections: [] },
  ];
}
