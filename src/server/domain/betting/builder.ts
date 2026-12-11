/** Tipos e textos do "criar aposta", usados no servidor e no bilhete. */
import type { BuilderQuoteResult } from "@/server/domain/odds/advanced";

export type BuilderQuote =
  | { ok: true; oddMilli: number; eventId: string }
  | { ok: false; code: Exclude<BuilderQuoteResult, { ok: true }>["code"] }
  | { ok: false; code: "ONE_EVENT" | "NOT_FOOTBALL" | "CLOSED" };

export const BUILDER_ERRORS: Record<Exclude<BuilderQuote, { ok: true }>["code"], string> = {
  TOO_FEW: "Escolha pelo menos 2 seleções do mesmo jogo.",
  TOO_MANY: "No máximo 6 seleções.",
  SAME_MARKET: "Uma seleção por mercado.",
  NOT_ALLOWED: "Algum mercado não entra no criar aposta (handicap asiático, por exemplo).",
  IMPOSSIBLE: "Essas seleções não podem acontecer juntas.",
  ONE_EVENT: "Todas as seleções precisam ser do mesmo jogo.",
  NOT_FOOTBALL: "Criar aposta só existe no futebol.",
  CLOSED: "Criar aposta só antes do início do jogo.",
};
