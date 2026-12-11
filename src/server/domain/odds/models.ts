/**
 * Modelos de probabilidade "justa" usados quando não há odd de provider.
 * Todos puros e determinísticos.
 */

/** Chance de A vencer B na escala Elo; `advantage` soma pontos a A (mando de campo). */
export function eloWinProbability(ratingA: number, ratingB: number, advantage = 0): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA - advantage) / 400));
}

/** Função de distribuição da normal padrão (aproximação de Abramowitz-Stegun 7.1.26, erro < 1,5e-7). */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t *
    (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/** P(total > linha) supondo total ~ Normal(média, dp). Linha ×100. */
export function totalOverProbability(mean: number, sd: number, lineX100: number): number {
  return 1 - normalCdf((lineX100 / 100 - mean) / sd);
}

// ───────────── Futebol: Poisson independente ─────────────

const HOME_ADVANTAGE_ELO = 60;

/** Gols esperados a partir dos ratings. Calibrado para ~2,6 gols por jogo entre times iguais. */
export function footballExpectedGoals(homeRating: number, awayRating: number) {
  const diff = homeRating - awayRating + HOME_ADVANTAGE_ELO;
  const clamp = (x: number) => Math.min(4.5, Math.max(0.2, x));
  return {
    home: clamp(1.35 * 10 ** (diff / 1600)),
    away: clamp(1.2 * 10 ** (-diff / 1600)),
  };
}

const MAX_GOALS = 15;
export const FOOTBALL_TOTAL_LINES = [50, 150, 250, 350, 450] as const;

function poissonPmf(lambda: number, max: number): number[] {
  const out = [Math.exp(-lambda)];
  for (let k = 1; k <= max; k++) out.push((out[k - 1]! * lambda) / k);
  return out;
}

/**
 * Probabilidades dos mercados de futebol com gols Poisson independentes. Ao vivo, `lambda` é o que falta de jogo e
 * `h0`/`a0` é o placar atual: as probabilidades valem para o placar final.
 */
export function footballMarkets(lambdaHome: number, lambdaAway: number, h0 = 0, a0 = 0) {
  const ph = poissonPmf(lambdaHome, MAX_GOALS);
  const pa = poissonPmf(lambdaAway, MAX_GOALS);
  let mass = 0;
  for (const x of ph) for (const y of pa) mass += x * y;

  let home = 0;
  let draw = 0;
  let away = 0;
  let bttsYes = 0;
  const totals = new Array<number>(2 * MAX_GOALS + 1 + h0 + a0).fill(0);
  const correctScore: Record<string, number> = {};

  for (let x = 0; x <= MAX_GOALS; x++) {
    for (let y = 0; y <= MAX_GOALS; y++) {
      const p = (ph[x]! * pa[y]!) / mass;
      const h = h0 + x;
      const a = a0 + y;
      if (h > a) home += p;
      else if (h === a) draw += p;
      else away += p;
      if (h > 0 && a > 0) bttsYes += p;
      totals[h + a]! += p;
      correctScore[`${h}-${a}`] = p;
    }
  }

  const over: Record<number, number> = {};
  const under: Record<number, number> = {};
  for (const line of FOOTBALL_TOTAL_LINES) {
    const u = totals.slice(0, Math.floor(line / 100) + 1).reduce((s, p) => s + p, 0);
    under[line] = u;
    over[line] = 1 - u;
  }

  return {
    home,
    draw,
    away,
    homeOrDraw: home + draw,
    homeOrAway: home + away,
    drawOrAway: draw + away,
    over,
    under,
    bttsYes,
    bttsNo: 1 - bttsYes,
    correctScore,
    totals,
  };
}

/** P(total de gols > linha), a partir da distribuição de totais. */
export function overProbability(totals: readonly number[], lineX100: number): number {
  return totals.reduce((s, p, n) => (n * 100 > lineX100 ? s + p : s), 0);
}

/** P(vencer uma melhor-de-`toWin` sets) com sets independentes de chance `s`, partindo de (`won`, `lost`). */
export function setsWinProbability(s: number, toWin: number, won = 0, lost = 0): number {
  if (won >= toWin) return 1;
  if (lost >= toWin) return 0;
  return (
    s * setsWinProbability(s, toWin, won + 1, lost) +
    (1 - s) * setsWinProbability(s, toWin, won, lost + 1)
  );
}

/** Chance por set que dá a chance de partida `p` numa melhor-de-`toWin` (bisseção). */
export function setProbabilityFor(p: number, toWin: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (setsWinProbability(mid, toWin) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ───────────── Corridas ─────────────

/** Chance de vitória de cada corredor: força 10^(rating/400), normalizada (Elo multi-competidor). */
export function raceWinProbabilities(ratings: readonly number[]): number[] {
  const max = Math.max(...ratings);
  const strength = ratings.map((r) => 10 ** ((r - max) / 400));
  const total = strength.reduce((a, b) => a + b, 0);
  return strength.map((s) => s / total);
}

/**
 * Modelo de Harville: P(corredor i chegar entre os `places` primeiros).
 * A chance de ser o próximo a cruzar é p_i / (1 − soma de quem já cruzou).
 */
export function harvillePlace(win: readonly number[], places: number): number[] {
  const n = win.length;
  const result = new Array<number>(n).fill(0);
  const used = new Array<boolean>(n).fill(false);

  const walk = (depth: number, prob: number, usedMass: number) => {
    if (depth === places) return;
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      const p = prob * (win[i]! / (1 - usedMass));
      result[i]! += p;
      used[i] = true;
      walk(depth + 1, p, usedMass + win[i]!);
      used[i] = false;
    }
  };

  walk(0, 1, 0);
  return result;
}

// ───────────── Tênis ─────────────

/**
 * Melhor de 3 sets com sets independentes: P(partida) = s²(3 − 2s).
 * Dada a chance de vencer a partida, acha s por bisseção e devolve a chance de ir ao 3º set, 2s(1 − s).
 */
export function tennisBestOfThree(matchProbability: number) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (mid * mid * (3 - 2 * mid) < matchProbability) lo = mid;
    else hi = mid;
  }
  const s = (lo + hi) / 2;
  return { setProbability: s, threeSets: 2 * s * (1 - s) };
}
