/**
 * Liquidação: resultado de cada seleção a partir do resultado final, e retorno de cada aposta. Puro e testado.
 * Dinheiro em centavos, odds em milésimos, retorno sempre arredondado para baixo (nunca a favor do apostador).
 */
import { settleExotic } from "@/server/domain/odds/exotic";
import { CORRECT_SCORES } from "@/server/domain/odds/advanced";
import type { Outcome } from "@/server/domain/events/outcome";
import { binomial, combinations, parseSystem } from "./slip";

export type LegResult = "PENDING" | "WIN" | "LOSE" | "VOID" | "HALF_WIN" | "HALF_LOSE";
export type FinalResult = Exclude<LegResult, "PENDING">;

/**
 * Resultado de uma linha "asiática", dado quanto o lado apostado sobrou sobre a linha (×100). Linha de quarto
 * (x,25 / x,75) divide a aposta em duas metades, nas linhas vizinhas: uma metade pode ganhar e a outra empatar.
 */
export function asianResult(marginX100: number): FinalResult {
  const whole = (m: number): "WIN" | "LOSE" | "VOID" => (m > 0 ? "WIN" : m < 0 ? "LOSE" : "VOID");
  if (marginX100 % 50 === 0) return whole(marginX100);
  const a = whole(marginX100 - 25);
  const b = whole(marginX100 + 25);
  if (a === b) return a;
  // As duas metades caem em linhas vizinhas: uma delas é sempre devolução.
  const other = a === "VOID" ? b : a;
  return other === "WIN" ? "HALF_WIN" : "HALF_LOSE";
}

export type MarketRef = { type: string; lineX100: number | null };

/**
 * Resultado de uma seleção. `null` quando o mercado ainda não sabe se liquidar com este tipo de resultado (fica
 * pendente; não paga nem perde por engano).
 */
/** O que além do placar a liquidação precisa (escanteios e cartões da linha do tempo, artilheiros, método no MMA). */
export type MatchExtras = {
  corners?: number;
  cards?: number;
  /** Códigos `PLAYER:...` de quem marcou. */
  scorers?: ReadonlySet<string>;
  method?: string;
};

export function settleSelection(
  market: MarketRef,
  code: string,
  outcome: Outcome,
  extras: MatchExtras = {},
): FinalResult | null {
  if (outcome.kind === "RACE") {
    if (market.type === "RACE_EXACTA" || market.type === "RACE_TRIFECTA")
      return settleExotic(code, outcome.order);
    const n = code.startsWith("RUNNER:") ? Number(code.slice(7)) : NaN;
    const pos = outcome.order.indexOf(n);
    if (pos < 0) return "VOID"; // não correu
    if (market.type === "RACE_WIN") return pos === 0 ? "WIN" : "LOSE";
    if (market.type === "RACE_PLACE") {
      const places = Math.round((market.lineX100 ?? 300) / 100);
      return pos < places ? "WIN" : "LOSE";
    }
    return null;
  }

  const { home, away } = outcome;
  const winner = home > away ? "HOME" : home < away ? "AWAY" : "DRAW";
  const line = market.lineX100;
  const pick = (ok: boolean): FinalResult => (ok ? "WIN" : "LOSE");

  switch (market.type) {
    case "MATCH_RESULT":
      return pick(code === winner);
    case "MONEYLINE":
      return winner === "DRAW" ? "VOID" : pick(code === winner);
    case "DOUBLE_CHANCE":
      if (code === "1X") return pick(winner !== "AWAY");
      if (code === "12") return pick(winner !== "DRAW");
      if (code === "X2") return pick(winner !== "HOME");
      return null;
    case "BTTS":
      return pick((home > 0 && away > 0) === (code === "YES"));
    case "TOTALS": {
      if (line === null) return null;
      const total = (home + away) * 100;
      if (code === "OVER") return asianResult(total - line);
      if (code === "UNDER") return asianResult(line - total);
      return null;
    }
    case "ASIAN_HANDICAP": {
      // A linha vale para o mandante; o visitante leva a linha com o sinal trocado.
      if (line === null) return null;
      const diff = (home - away) * 100;
      if (code === "HOME") return asianResult(diff + line);
      if (code === "AWAY") return asianResult(-diff - line);
      return null;
    }
    case "HANDICAP": {
      // Europeu, com empate: linha inteira aplicada ao mandante.
      if (line === null) return null;
      const adj = (home - away) * 100 + line;
      const res = adj > 0 ? "HOME" : adj < 0 ? "AWAY" : "DRAW";
      return pick(code === res);
    }
    case "CORRECT_SCORE": {
      const score = `${home}-${away}`;
      if (code === "OUTRO") return pick(!(CORRECT_SCORES as readonly string[]).includes(score));
      return pick(code === score);
    }
    case "CORNERS_TOTAL":
    case "CARDS_TOTAL": {
      const n = market.type === "CORNERS_TOTAL" ? extras.corners : extras.cards;
      if (n === undefined || line === null) return null;
      const diff = n * 100 - line;
      if (diff === 0) return "VOID";
      if (code === "OVER") return pick(diff > 0);
      if (code === "UNDER") return pick(diff < 0);
      return null;
    }
    case "PLAYER_TO_SCORE":
      return extras.scorers ? pick(extras.scorers.has(code)) : null;
    case "METHOD_OF_VICTORY":
      return extras.method ? pick(code === `${winner}:${extras.method}`) : null;
    default:
      return null;
  }
}

/** Fator de cada perna em 1/2000 (WIN = 2×odd): meia vitória vira número inteiro sem perder precisão. */
export function factor2000(result: FinalResult, oddMilli: number): bigint {
  switch (result) {
    case "WIN":
      return BigInt(oddMilli * 2);
    case "HALF_WIN":
      return BigInt(oddMilli + 1000);
    case "VOID":
      return 2000n;
    case "HALF_LOSE":
      return 1000n;
    case "LOSE":
      return 0n;
  }
}

/** Retorno de uma linha (simples ou múltipla) com as pernas já resolvidas. */
export function lineReturnCents(
  stakeCents: number,
  legs: readonly { oddMilli: number; result: FinalResult }[],
): number {
  let num = BigInt(stakeCents);
  let den = 1n;
  for (const l of legs) {
    num *= factor2000(l.result, l.oddMilli);
    den *= 2000n;
  }
  return Number(num / den);
}

export type BetToSettle = {
  kind: "SINGLE" | "MULTIPLE" | "SYSTEM" | "BUILDER";
  systemSpec: string | null;
  stakeCents: number;
  /** Odd única do BUILDER (a correlação entre as pernas já está nela). */
  combinedOddMilli?: number | null;
  legs: { oddMilli: number; result: LegResult }[];
};
export type BetSettlement = { status: "WON" | "LOST" | "VOID"; returnCents: number };

/** Liquida a aposta, ou `null` se ainda depende de perna pendente. */
export function settleBet(bet: BetToSettle): BetSettlement | null {
  const results = bet.legs.map((l) => l.result);
  if (bet.kind !== "SYSTEM" && results.includes("LOSE")) return { status: "LOST", returnCents: 0 };
  if (results.includes("PENDING")) return null;
  const legs = bet.legs as { oddMilli: number; result: FinalResult }[];

  if (bet.kind === "BUILDER") {
    // A odd foi calculada para o conjunto: não dá para recalcular sem uma perna. Qualquer
    // anulação devolve a aposta; meia vitória/derrota não existe nos mercados do builder.
    if (results.some((r) => r !== "WIN")) return { status: "VOID", returnCents: bet.stakeCents };
    if (!bet.combinedOddMilli) throw new Error("aposta BUILDER sem odd combinada");
    return {
      status: "WON",
      returnCents: lineReturnCents(bet.stakeCents, [
        { oddMilli: bet.combinedOddMilli, result: "WIN" },
      ]),
    };
  }

  let returnCents: number;
  if (bet.kind === "SYSTEM") {
    const { k, n } = parseSystem(bet.systemSpec ?? "");
    if (n !== legs.length) throw new Error(`sistema ${bet.systemSpec} com ${legs.length} pernas`);
    const perLine = bet.stakeCents / binomial(n, k);
    if (!Number.isInteger(perLine)) throw new Error("valor por linha não é inteiro");
    returnCents = combinations(n, k).reduce(
      (sum, idx) =>
        sum +
        lineReturnCents(
          perLine,
          idx.map((i) => legs[i]!),
        ),
      0,
    );
  } else {
    returnCents = lineReturnCents(bet.stakeCents, legs);
  }

  if (results.every((r) => r === "VOID")) return { status: "VOID", returnCents: bet.stakeCents };
  const won = returnCents > 0 && results.some((r) => r === "WIN" || r === "HALF_WIN");
  return { status: won ? "WON" : "LOST", returnCents };
}
