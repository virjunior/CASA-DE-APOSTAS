/**
 * Mercados avançados (fase 9): handicap asiático, placar exato, escanteios, cartões, artilheiro e método de vitória.
 * E a conta do "criar aposta" (bet builder): probabilidade conjunta pela grade de placares, então seleções que andam
 * juntas (vitória + mais de 2,5) não são multiplicadas como se fossem independentes.
 */
import { createRng } from "@/server/domain/random/rng";
import { ladderFloor, MIN_ODD_MILLI } from "./margin";
import { footballExpectedGoals } from "./models";
import { FIRST_NAMES, LAST_NAMES } from "@/server/seed/names";

const GRID_MAX = 10;

function pmf(lambda: number, max: number): number[] {
  const out = [Math.exp(-lambda)];
  for (let k = 1; k <= max; k++) out.push((out[k - 1]! * lambda) / k);
  return out;
}

/** P(placar = h-a), gols Poisson independentes, normalizada até 10 gols de cada lado. */
export function scoreGrid(lambdaHome: number, lambdaAway: number): number[][] {
  const ph = pmf(lambdaHome, GRID_MAX);
  const pa = pmf(lambdaAway, GRID_MAX);
  let mass = 0;
  const grid = ph.map((x) => pa.map((y) => ((mass += x * y), x * y)));
  return grid.map((row) => row.map((p) => p / mass));
}

/** P(X > linha) para contagem Poisson (escanteios, cartões). Linha ×100 terminada em 50. */
export function poissonOver(mean: number, lineX100: number): number {
  const k = Math.floor(lineX100 / 100);
  return 1 - pmf(mean, k).reduce((s, p) => s + p, 0);
}

// ── Escanteios e cartões: as mesmas médias que o simulador ao vivo usa para sortear os lances. ──
export const CORNERS_MEAN = 9.5;
export const YELLOW_MEAN = 3.6;
export const RED_PROBABILITY = 0.12;
/** Cartões = amarelos + vermelhos (cada um conta 1). */
export const CARDS_MEAN = YELLOW_MEAN + RED_PROBABILITY;
export const CORNERS_LINE = 950;
export const CARDS_LINE = 350;

// ── Handicap asiático ──

/** Resultado de quem leva a linha, pela diferença de gols do lado (com a linha já somada, ×100). */
function asianSide(marginX100: number): { win: number; lose: number } {
  if (marginX100 >= 50) return { win: 1, lose: 0 };
  if (marginX100 === 25) return { win: 0.5, lose: 0 };
  if (marginX100 === 0) return { win: 0, lose: 0 };
  if (marginX100 === -25) return { win: 0, lose: 0.5 };
  return { win: 0, lose: 1 };
}

/**
 * Probabilidades "equivalentes" (1 ÷ odd justa) dos dois lados numa linha asiática do mandante (−50 = mandante −0,5).
 * Devolução e meio resultado entram na conta: odd justa = 1 + P(perde) ÷ P(ganha), em unidades de aposta.
 */
export function asianProbabilities(grid: number[][], homeLineX100: number) {
  let hw = 0;
  let hl = 0;
  grid.forEach((row, h) =>
    row.forEach((p, a) => {
      const s = asianSide((h - a) * 100 + homeLineX100);
      hw += p * s.win;
      hl += p * s.lose;
    }),
  );
  // Para o visitante, ganhar e perder trocam de lugar.
  const homeFair = 1 + hl / hw;
  const awayFair = 1 + hw / hl;
  const qh = 1 / homeFair;
  const qa = 1 / awayFair;
  return { home: qh / (qh + qa), away: qa / (qh + qa) };
}

/** Linha do mandante (múltipla de 0,25, de −3 a +3) que deixa os dois lados mais perto de 50%. */
export function balancedAsianLine(grid: number[][]): number {
  let best = 0;
  let gap = Infinity;
  for (let line = -300; line <= 300; line += 25) {
    const p = asianProbabilities(grid, line);
    const g = Math.abs(p.home - 0.5);
    if (g < gap - 1e-9) {
      gap = g;
      best = line;
    }
  }
  return best;
}

// ── Placar exato ──

export const CORRECT_SCORES = [
  "1-0",
  "2-0",
  "2-1",
  "3-0",
  "3-1",
  "3-2",
  "0-0",
  "1-1",
  "2-2",
  "3-3",
  "0-1",
  "0-2",
  "1-2",
  "0-3",
  "1-3",
  "2-3",
] as const;
export const OTHER_SCORE = "OUTRO";

export function correctScoreProbabilities(grid: number[][]): Record<string, number> {
  const out: Record<string, number> = {};
  let listed = 0;
  for (const s of CORRECT_SCORES) {
    const [h, a] = s.split("-").map(Number) as [number, number];
    out[s] = grid[h]![a]!;
    listed += out[s];
  }
  out[OTHER_SCORE] = Math.max(1e-6, 1 - listed);
  return out;
}

// ── Artilheiros: três atacantes por time, gerados do id do time (sem tabela de jogadores). ──

export type Scorer = { code: string; name: string; share: number };
/** Parte dos gols do time que cada um faz; o resto vai para "outros". */
const SHARES = [0.3, 0.2, 0.12] as const;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function squadFor(teamId: string): Scorer[] {
  const rng = createRng(hash(teamId));
  const used = new Set<string>();
  return SHARES.map((share, i) => {
    let name = "";
    do name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
    while (used.has(name));
    used.add(name);
    return { code: `PLAYER:${teamId}:${i}`, name, share };
  });
}

/** P(marca pelo menos um gol), com os gols do time Poisson(λ) e cada gol dele com probabilidade `share`. */
export function anytimeScorerProbability(lambdaTeam: number, share: number): number {
  return 1 - Math.exp(-lambdaTeam * share);
}

/** Quem fez cada gol do time (função pura da semente): lista de códigos, `null` para os "outros". */
export function goalScorers(
  simSeed: number,
  goals: number,
  squad: Scorer[],
  side: "HOME" | "AWAY",
) {
  const rng = createRng((simSeed ^ (side === "HOME" ? 0x2c1b3c6d : 0x297a2d39)) >>> 0);
  const out: (string | null)[] = [];
  for (let g = 0; g < goals; g++) {
    let x = rng.next();
    let who: string | null = null;
    for (const s of squad) {
      if (x < s.share) {
        who = s.code;
        break;
      }
      x -= s.share;
    }
    out.push(who);
  }
  return out;
}

// ── MMA: método de vitória ──

export const MMA_METHODS = ["KO", "SUB", "DEC"] as const;
export type MmaMethod = (typeof MMA_METHODS)[number];
export const MMA_METHOD_SHARE: Record<MmaMethod, number> = { KO: 0.45, SUB: 0.2, DEC: 0.35 };
export const MMA_METHOD_LABEL: Record<MmaMethod, string> = {
  KO: "nocaute",
  SUB: "finalização",
  DEC: "decisão",
};

/** Como a luta acabou (função pura da semente; o vencedor vem de `finalOutcome`). */
export function mmaMethod(simSeed: number): MmaMethod {
  const x = createRng((simSeed ^ 0x6a09e667) >>> 0).next();
  return x < MMA_METHOD_SHARE.KO
    ? "KO"
    : x < MMA_METHOD_SHARE.KO + MMA_METHOD_SHARE.SUB
      ? "SUB"
      : "DEC";
}

// ── Criar aposta (bet builder) ──

export const BUILDER_MARGIN_BPS = 1000;
export const BUILDER_MAX_LEGS = 6;
/** Mercados que entram no "criar aposta" (os de linha inteira/quarto ficam fora: têm devolução). */
export const BUILDER_MARKETS = [
  "MATCH_RESULT",
  "DOUBLE_CHANCE",
  "TOTALS",
  "BTTS",
  "CORRECT_SCORE",
  "CORNERS_TOTAL",
  "CARDS_TOTAL",
  "PLAYER_TO_SCORE",
] as const;

export type BuilderLeg = { type: string; lineX100: number | null; code: string };

/** Condição de uma perna sobre o placar final; `null` = não depende do placar. */
function scoreCondition(leg: BuilderLeg): ((h: number, a: number) => number) | null {
  const line = (leg.lineX100 ?? 0) / 100;
  switch (leg.type) {
    case "MATCH_RESULT":
      return (h, a) => +(leg.code === "HOME" ? h > a : leg.code === "AWAY" ? h < a : h === a);
    case "DOUBLE_CHANCE":
      return (h, a) => +(leg.code === "1X" ? h >= a : leg.code === "X2" ? h <= a : h !== a);
    case "TOTALS":
      return (h, a) => +(leg.code === "OVER" ? h + a > line : h + a < line);
    case "BTTS":
      return (h, a) => +(leg.code === "YES" ? h > 0 && a > 0 : !(h > 0 && a > 0));
    case "CORRECT_SCORE":
      if (leg.code === OTHER_SCORE)
        return (h, a) => +!(CORRECT_SCORES as readonly string[]).includes(`${h}-${a}`);
      return (h, a) => +(`${h}-${a}` === leg.code);
    default:
      return null;
  }
}

/**
 * Probabilidade de todas as pernas darem certo juntas. Placar: soma na grade. Artilheiro: dado o número de gols do
 * time, P(marcar) = 1 − (1 − parte)^gols. Escanteios e cartões não dependem do placar no simulador: multiplicam.
 * `null` se alguma perna não for de mercado aceito.
 */
export function builderProbability(
  lambdaHome: number,
  lambdaAway: number,
  legs: readonly BuilderLeg[],
  scorer: (code: string) => { side: "HOME" | "AWAY"; share: number } | null,
): number | null {
  const conds: ((h: number, a: number) => number)[] = [];
  let independent = 1;
  for (const leg of legs) {
    if (!(BUILDER_MARKETS as readonly string[]).includes(leg.type)) return null;
    const c = scoreCondition(leg);
    if (c) {
      conds.push(c);
      continue;
    }
    if (leg.type === "CORNERS_TOTAL" || leg.type === "CARDS_TOTAL") {
      const over = poissonOver(
        leg.type === "CORNERS_TOTAL" ? CORNERS_MEAN : CARDS_MEAN,
        leg.lineX100 ?? 0,
      );
      independent *= leg.code === "OVER" ? over : 1 - over;
      continue;
    }
    if (leg.type === "PLAYER_TO_SCORE") {
      const s = scorer(leg.code);
      if (!s) return null;
      conds.push((h, a) => 1 - (1 - s.share) ** (s.side === "HOME" ? h : a));
      continue;
    }
    return null;
  }
  let joint = 0;
  scoreGrid(lambdaHome, lambdaAway).forEach((row, h) =>
    row.forEach((p, a) => {
      let x = p;
      for (const c of conds) {
        x *= c(h, a);
        if (x === 0) break;
      }
      joint += x;
    }),
  );
  return joint * independent;
}

/** Odd do "criar aposta" a partir da probabilidade conjunta, com a margem própria; `null` se for (quase) impossível. */
export function builderOddMilli(probability: number): number | null {
  if (!(probability >= 0.001)) return null;
  const odd = ladderFloor(Math.floor(1000 / (probability * (1 + BUILDER_MARGIN_BPS / 10_000))));
  return Math.max(MIN_ODD_MILLI, odd);
}

export type BuilderQuoteInput = {
  home: { id: string; rating: number };
  away: { id: string; rating: number };
  /** Pernas com o id do mercado, para barrar duas seleções do mesmo mercado. */
  legs: readonly (BuilderLeg & { marketId: string })[];
};
export type BuilderQuoteResult =
  | { ok: true; oddMilli: number; probability: number }
  | { ok: false; code: "TOO_FEW" | "TOO_MANY" | "SAME_MARKET" | "NOT_ALLOWED" | "IMPOSSIBLE" };

/**
 * Cotação do "criar aposta": a odd sai da probabilidade **conjunta** das pernas no placar simulado
 * (vitória + mais de 2,5 não é o produto das duas odds), com a margem própria do builder.
 */
export function quoteBuilder({ home, away, legs }: BuilderQuoteInput): BuilderQuoteResult {
  if (legs.length < 2) return { ok: false, code: "TOO_FEW" };
  if (legs.length > BUILDER_MAX_LEGS) return { ok: false, code: "TOO_MANY" };
  if (new Set(legs.map((l) => l.marketId)).size !== legs.length)
    return { ok: false, code: "SAME_MARKET" };

  const xg = footballExpectedGoals(home.rating, away.rating);
  const p = builderProbability(xg.home, xg.away, legs, (code) => {
    const [, teamId, idx] = code.split(":");
    const side = teamId === home.id ? "HOME" : teamId === away.id ? "AWAY" : null;
    const s = side && teamId ? squadFor(teamId)[Number(idx)] : undefined;
    return side && s ? { side, share: s.share } : null;
  });
  if (p === null) return { ok: false, code: "NOT_ALLOWED" };
  const odd = builderOddMilli(p);
  return odd === null
    ? { ok: false, code: "IMPOSSIBLE" }
    : { ok: true, oddMilli: odd, probability: p };
}
