/**
 * "Criar aposta" (bet builder): várias seleções do MESMO jogo de futebol numa aposta só, com odd da
 * probabilidade conjunta (D19). Só antes do início: ao vivo a odd correlacionada mudaria a cada lance.
 */
import "server-only";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { eventStatusAt } from "@/server/domain/events/status";
import type { BuilderQuote } from "@/server/domain/betting/builder";
import { quoteBuilder } from "@/server/domain/odds/advanced";

/** O que a cotação precisa de cada seleção (também usado pelo placeBets, dentro da transação). */
export const builderSelectionInclude = {
  market: {
    include: {
      selections: { select: { id: true, code: true, oddMilli: true, shiftBps: true } },
      event: {
        include: {
          competition: { include: { sport: true } },
          participants: {
            select: {
              role: true,
              participantId: true,
              participant: { select: { rating: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.SelectionInclude;

export type BuilderRow = Prisma.SelectionGetPayload<{ include: typeof builderSelectionInclude }>;

export type { BuilderQuote } from "@/server/domain/betting/builder";

/** Cotação a partir das linhas do banco; a ordem de `ids` não importa. */
export function builderQuoteFromRows(
  rows: readonly BuilderRow[],
  ids: readonly string[],
  now: Date,
): BuilderQuote {
  if (rows.length !== ids.length) return { ok: false, code: "CLOSED" };
  const events = new Set(rows.map((r) => r.market.eventId));
  if (events.size !== 1) return { ok: false, code: "ONE_EVENT" };
  const ev = rows[0]!.market.event;
  if (ev.competition.sport.slug !== "futebol") return { ok: false, code: "NOT_FOOTBALL" };
  const st = eventStatusAt(
    { startsAt: ev.startsAt, status: ev.status, sportSlug: ev.competition.sport.slug },
    now,
  );
  if (st !== "SCHEDULED") return { ok: false, code: "CLOSED" };
  if (rows.some((r) => r.market.status !== "OPEN" || r.result !== "PENDING"))
    return { ok: false, code: "CLOSED" };

  const side = (role: "HOME" | "AWAY") => {
    const p = ev.participants.find((x) => x.role === role);
    return p && { id: p.participantId, rating: p.participant.rating };
  };
  const home = side("HOME");
  const away = side("AWAY");
  if (!home || !away) return { ok: false, code: "NOT_ALLOWED" };

  const q = quoteBuilder({
    home,
    away,
    legs: rows.map((r) => ({
      marketId: r.marketId,
      type: r.market.type,
      lineX100: r.market.lineX100,
      code: r.code,
    })),
  });
  return q.ok ? { ok: true, oddMilli: q.oddMilli, eventId: ev.id } : q;
}

export async function builderQuote(
  db: PrismaClient,
  ids: readonly string[],
  now = new Date(),
): Promise<BuilderQuote> {
  if (new Set(ids).size !== ids.length) return { ok: false, code: "SAME_MARKET" };
  const rows = await db.selection.findMany({
    where: { id: { in: [...ids] } },
    include: builderSelectionInclude,
  });
  return builderQuoteFromRows(rows, ids, now);
}
