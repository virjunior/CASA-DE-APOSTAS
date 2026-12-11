/**
 * Odds ao vivo: recalculadas do estado do jogo (placar e tempo que falta) com os mesmos modelos do pré-jogo, e a
 * mesma margem do mercado. Puras: o servidor calcula na hora em que alguém lê, sem processo rodando por trás.
 */
import { HOME_ADVANTAGE } from "@/server/domain/events/outcome";
import { applyMargin, applyMarginEach } from "@/server/domain/odds/margin";
import { basketballExpectedTotal } from "@/server/domain/odds/markets";
import {
  eloWinProbability,
  footballExpectedGoals,
  footballMarkets,
  normalCdf,
  overProbability,
  setProbabilityFor,
  setsWinProbability,
} from "@/server/domain/odds/models";
import type { LiveState, Timeline } from "./timeline";

export type LiveMarketInput = {
  type: string;
  lineX100: number | null;
  marginBps: number;
  selections: { id: string; code: string }[];
};

export type LiveCtx = {
  timeline: Timeline;
  state: LiveState;
  homeRating: number;
  awayRating: number;
};

export type LiveMarketOdds = { open: boolean; odds: Record<string, number> };

/** Mercado decidido (ou quase): fecha em vez de oferecer 1,01. */
const DECIDED = 0.97;

const SETS_TO_WIN = { tenis: 2, volei: 3, esports: 2 } as const;

/** Probabilidade de cada seleção pelo estado atual; `null` se o mercado não tem modelo ao vivo. */
export function liveProbabilities(m: LiveMarketInput, ctx: LiveCtx): Record<string, number> | null {
  const { timeline: t, state: st, homeRating: h, awayRating: a } = ctx;
  const rem = 1 - st.progress;

  if (t.sportSlug === "futebol") {
    const xg = footballExpectedGoals(h, a);
    const p = footballMarkets(xg.home * rem, xg.away * rem, st.home, st.away);
    switch (m.type) {
      case "MATCH_RESULT":
        return { HOME: p.home, DRAW: p.draw, AWAY: p.away };
      case "DOUBLE_CHANCE":
        return { "1X": p.homeOrDraw, "12": p.homeOrAway, X2: p.drawOrAway };
      case "BTTS":
        return { YES: p.bttsYes, NO: p.bttsNo };
      case "TOTALS": {
        if (m.lineX100 === null) return null;
        const over = overProbability(p.totals, m.lineX100);
        return { OVER: over, UNDER: 1 - over };
      }
      default:
        return null;
    }
  }

  if (t.sportSlug === "basquete") {
    const mean = basketballExpectedTotal({ name: "", rating: h }, { name: "", rating: a });
    const edge = (eloWinProbability(h, a, HOME_ADVANTAGE.basquete) - 0.5) * 24;
    const sdDiff = Math.max(0.5, 12.7 * Math.sqrt(rem));
    const sdTotal = Math.max(0.5, 14 * Math.sqrt(rem));
    if (m.type === "MONEYLINE") {
      const home = normalCdf((st.home - st.away + edge * rem) / sdDiff);
      return { HOME: home, AWAY: 1 - home };
    }
    if (m.type === "TOTALS" && m.lineX100 !== null) {
      const over = 1 - normalCdf((m.lineX100 / 100 - (st.home + st.away + mean * rem)) / sdTotal);
      return { OVER: over, UNDER: 1 - over };
    }
    return null;
  }

  if (t.sportSlug === "tenis" || t.sportSlug === "volei" || t.sportSlug === "esports") {
    const toWin = SETS_TO_WIN[t.sportSlug];
    const s = setProbabilityFor(eloWinProbability(h, a, HOME_ADVANTAGE[t.sportSlug]), toWin);
    if (m.type === "MONEYLINE") {
      const home = setsWinProbability(s, toWin, st.home, st.away);
      return { HOME: home, AWAY: 1 - home };
    }
    if (m.type === "TOTALS" && t.sportSlug === "tenis" && m.lineX100 === 250) {
      // Mais de 2,5 sets = vai ao 3º set = ninguém fecha em 2-0.
      const pStraight = straightSets(s, st.home, st.away);
      return { OVER: 1 - pStraight, UNDER: pStraight };
    }
    return null;
  }

  return null;
}

/** P(melhor de 3 terminar em 2-0 para alguém), partindo do placar de sets atual. */
function straightSets(s: number, home: number, away: number): number {
  if (home + away === 0) return s * s + (1 - s) * (1 - s);
  if (home === 1 && away === 0) return s;
  if (home === 0 && away === 1) return 1 - s;
  return (home === 2 && away === 0) || (home === 0 && away === 2) ? 1 : 0;
}

/** Odds atuais de um mercado ao vivo. Fechado se suspenso, sem modelo ou já decidido. */
export function liveMarketOdds(m: LiveMarketInput, ctx: LiveCtx): LiveMarketOdds {
  const closed: LiveMarketOdds = { open: false, odds: {} };
  if (ctx.state.suspended) return closed;
  const probs = liveProbabilities(m, ctx);
  if (!probs) return closed;
  const list = m.selections.map((s) => probs[s.code]);
  if (list.some((p) => p === undefined || !Number.isFinite(p))) return closed;
  const ps = list as number[];
  if (Math.max(...ps) > DECIDED) return closed;
  const odds =
    m.type === "DOUBLE_CHANCE" ? applyMarginEach(ps, m.marginBps) : applyMargin(ps, m.marginBps);
  return {
    open: true,
    odds: Object.fromEntries(m.selections.map((s, i) => [s.id, odds[i]!])),
  };
}
