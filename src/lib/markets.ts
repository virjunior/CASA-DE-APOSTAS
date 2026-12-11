import { formatLine } from "./format";

export type MarketTypeName =
  | "MATCH_RESULT"
  | "MONEYLINE"
  | "DOUBLE_CHANCE"
  | "TOTALS"
  | "BTTS"
  | "HANDICAP"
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

const TITLES: Record<MarketTypeName, string> = {
  MATCH_RESULT: "Resultado final",
  MONEYLINE: "Vencedor",
  DOUBLE_CHANCE: "Dupla chance",
  TOTALS: "Total",
  BTTS: "Ambos marcam",
  HANDICAP: "Handicap",
  ASIAN_HANDICAP: "Handicap asiático",
  CORRECT_SCORE: "Placar exato",
  CORNERS_TOTAL: "Total de escanteios",
  CARDS_TOTAL: "Total de cartões",
  PLAYER_TO_SCORE: "Jogador marca",
  METHOD_OF_VICTORY: "Método de vitória",
  RACE_WIN: "Vencedor",
  RACE_PLACE: "Placê",
  RACE_EXACTA: "Exata",
  RACE_TRIFECTA: "Trifeta",
};

/** Título do mercado para a tela: "Total (2,5)", "Placê (3 primeiros)". */
export function marketTitle(type: MarketTypeName, lineX100: number | null): string {
  const base = TITLES[type];
  if (lineX100 === null) return base;
  if (type === "RACE_PLACE") return `${base} (${lineX100 / 100} primeiros)`;
  if (type === "TOTALS" || type === "CORNERS_TOTAL" || type === "CARDS_TOTAL")
    return `${base} (${formatLine(lineX100)})`;
  const sign = lineX100 > 0 ? "+" : "";
  return `${base} (${sign}${formatLine(lineX100)})`;
}

/** Mercado principal de cada esporte, o que aparece na lista de jogos. */
export const MAIN_MARKET: Record<string, MarketTypeName> = {
  futebol: "MATCH_RESULT",
  basquete: "MONEYLINE",
  tenis: "MONEYLINE",
  mma: "MONEYLINE",
  volei: "MONEYLINE",
  esports: "MONEYLINE",
  turfe: "RACE_WIN",
};
