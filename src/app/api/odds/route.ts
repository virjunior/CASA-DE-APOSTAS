import type { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { eventStatusAt } from "@/server/domain/events/status";
import { currentMarketOdds } from "@/server/live/live";

/** `live`: o jogo está ao vivo (a aposta passa pelo atraso de aceite, fase 18). */
export type OddsSnapshot = Record<string, { oddMilli: number; open: boolean; live?: boolean }>;

/** Odds atuais das seleções do bilhete: GET /api/odds?ids=a,b,c. Seleção que sumiu volta como fechada. */
export async function GET(req: NextRequest) {
  const ids = (req.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .filter((s) => /^[\w-]{1,64}$/.test(s))
    .slice(0, 20);
  const now = new Date();
  const rows = ids.length
    ? await prisma.selection.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          oddMilli: true,
          result: true,
          market: {
            select: {
              id: true,
              type: true,
              lineX100: true,
              marginBps: true,
              status: true,
              selections: { select: { id: true, code: true, oddMilli: true, shiftBps: true } },
              event: {
                select: {
                  id: true,
                  simSeed: true,
                  details: true,
                  startsAt: true,
                  status: true,
                  competition: { select: { sport: { select: { slug: true } } } },
                  participants: {
                    select: { role: true, participant: { select: { rating: true } } },
                  },
                },
              },
            },
          },
        },
      })
    : [];
  const out: OddsSnapshot = {};
  for (const id of ids) out[id] = { oddMilli: 0, open: false };
  for (const r of rows) {
    const ev = r.market.event;
    const st = eventStatusAt(
      { startsAt: ev.startsAt, status: ev.status, sportSlug: ev.competition.sport.slug },
      now,
    );
    const cur = currentMarketOdds(ev, r.market, now);
    out[r.id] = {
      oddMilli: cur.odds[r.id] ?? r.oddMilli,
      open: cur.open && r.result === "PENDING" && (st === "SCHEDULED" || st === "LIVE"),
      live: st === "LIVE",
    };
  }
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
