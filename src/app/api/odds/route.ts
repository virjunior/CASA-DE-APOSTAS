import type { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { eventStatusAt } from "@/server/domain/events/status";

export type OddsSnapshot = Record<string, { oddMilli: number; open: boolean }>;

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
              status: true,
              event: {
                select: {
                  startsAt: true,
                  status: true,
                  competition: { select: { sport: { select: { slug: true } } } },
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
    out[r.id] = {
      oddMilli: r.oddMilli,
      open:
        r.market.status === "OPEN" &&
        r.result === "PENDING" &&
        (st === "SCHEDULED" || st === "LIVE"),
    };
  }
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
