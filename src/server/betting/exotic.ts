/**
 * Exata e trifeta sob demanda (D21): acha ou cria a seleção da combinação, com a odd do modelo. Só antes da largada.
 */
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { eventStatusAt } from "@/server/domain/events/status";
import { exoticSelection, type ExoticType } from "@/server/domain/odds/exotic";
import { runnerRating } from "@/server/domain/odds/markets";

export type ExoticResult =
  | { ok: true; selectionId: string; marketId: string; label: string; oddMilli: number }
  | { ok: false; code: "NOT_FOUND" | "CLOSED" | "INVALID" };

export async function ensureExoticSelection(
  db: PrismaClient,
  input: { eventId: string; type: ExoticType; numbers: number[] },
  now: Date,
): Promise<ExoticResult> {
  const ev = await db.event.findUnique({
    where: { id: input.eventId },
    select: {
      startsAt: true,
      status: true,
      competition: { select: { sport: { select: { slug: true } } } },
      markets: {
        where: { type: input.type },
        select: { id: true, status: true, marginBps: true },
      },
      runners: {
        select: {
          number: true,
          scratched: true,
          horse: { select: { rating: true } },
          jockey: { select: { rating: true } },
        },
      },
    },
  });
  const market = ev?.markets[0];
  if (!ev || !market) return { ok: false, code: "NOT_FOUND" };
  const st = eventStatusAt(
    { startsAt: ev.startsAt, status: ev.status, sportSlug: ev.competition.sport.slug },
    now,
  );
  if (st !== "SCHEDULED" || market.status !== "OPEN") return { ok: false, code: "CLOSED" };

  const spec = exoticSelection(
    ev.runners.map((r) => ({
      number: r.number,
      scratched: r.scratched,
      rating: runnerRating(r.horse.rating, r.jockey?.rating ?? null),
    })),
    input.type,
    input.numbers,
    market.marginBps,
  );
  if (!spec) return { ok: false, code: "INVALID" };

  const found = () =>
    db.selection.findUnique({
      where: { marketId_code: { marketId: market.id, code: spec.code } },
      select: { id: true, oddMilli: true, label: true },
    });
  let sel = await found();
  if (!sel) {
    try {
      sel = await db.selection.create({
        data: { marketId: market.id, ...spec },
        select: { id: true, oddMilli: true, label: true },
      });
    } catch (e) {
      // Outra pessoa criou a mesma combinação agora.
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      sel = await found();
    }
  }
  if (!sel) return { ok: false, code: "NOT_FOUND" };
  return {
    ok: true,
    selectionId: sel.id,
    marketId: market.id,
    label: sel.label,
    oddMilli: sel.oddMilli,
  };
}
