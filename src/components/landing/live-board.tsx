import Link from "next/link";
import { connection } from "next/server";
import { eventTitle } from "@/components/catalog/event-row";
import { formatDayLabel, formatOdd, formatTime } from "@/lib/format";
import { listLive, listUpcoming, type EventCard } from "@/server/catalog/queries";

const ROWS = 5;

/** Quadro de jogos da landing: o que está rolando agora e o que vem a seguir, com as odds do momento. */
export async function LiveBoard() {
  await connection();
  const now = new Date();
  const live = (await listLive(now, { take: ROWS })).filter((e) => e.kind === "MATCH");
  const next =
    live.length < ROWS
      ? (await listUpcoming(now, { take: 20 })).filter((e) => e.kind === "MATCH")
      : [];
  const events = [...live, ...next].slice(0, ROWS);
  if (!events.length) return null;

  return (
    <ul className="flex flex-col divide-y divide-line border-y border-line">
      {events.map((e) => (
        <Row key={e.id} e={e} now={now} />
      ))}
    </ul>
  );
}

function Row({ e, now }: { e: EventCard; now: Date }) {
  const odds = e.mainMarket?.selections.slice(0, 3) ?? [];
  const isLive = e.status === "LIVE";
  return (
    <li>
      <Link
        prefetch={false}
        href={`/evento/${e.id}`}
        className="group grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 py-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]"
      >
        <span className="text-sm">
          {isLive ? (
            <span className="flex flex-col">
              <span className="font-semibold text-acid-ink">Ao vivo</span>
              <span className="tabular text-fg-muted">{e.live?.clock}</span>
            </span>
          ) : (
            <span className="flex flex-col text-fg-muted">
              <span>{formatDayLabel(e.startsAt, now)}</span>
              <span className="tabular">{formatTime(e.startsAt)}</span>
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium group-hover:underline group-hover:underline-offset-4">
            {eventTitle(e)}
            {isLive && e.homeScore !== null ? (
              <span className="ml-2 tabular font-semibold">
                {e.homeScore}–{e.awayScore}
              </span>
            ) : null}
          </span>
          <span className="truncate text-sm text-fg-muted">
            {e.sport.name}, {e.competition.name}
          </span>
        </span>
        <span className="col-span-2 flex gap-1.5 sm:col-span-1">
          {odds.map((s) => (
            <span
              key={s.id}
              className="flex min-w-16 flex-col items-center rounded-md border border-line px-2 py-1"
            >
              <span className="max-w-20 truncate text-xs text-fg-muted">
                {s.code === "HOME"
                  ? (e.home?.shortName ?? s.label)
                  : s.code === "AWAY"
                    ? (e.away?.shortName ?? s.label)
                    : s.label}
              </span>
              <span className="tabular font-semibold">{formatOdd(s.oddMilli)}</span>
            </span>
          ))}
        </span>
      </Link>
    </li>
  );
}
