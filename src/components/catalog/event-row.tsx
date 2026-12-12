import Link from "next/link";
import { cn } from "cn";
import { SelectableOdd } from "@/components/bet/selectable-odd";
import { formatDayShort, formatTime } from "@/lib/format";
import { marketTitle } from "@/lib/markets";
import type { EventCard } from "@/server/catalog/queries";
import { FavoriteButton } from "./favorite-button";
import { LiveScore } from "@/components/live/live-score";
import { LiveBadge } from "./live-badge";

export function eventTitle(e: Pick<EventCard, "home" | "away" | "name" | "competition">): string {
  if (e.home && e.away) return `${e.home.name} x ${e.away.name}`;
  return e.name ? `${e.name} · ${e.competition.name}` : e.competition.name;
}

/** Rótulo curto dentro do botão de odd, na lista: 1 · X · 2 no futebol, nome curto nos outros. */
export function shortLabel(code: string, label: string, e: EventCard) {
  if (code === "HOME") return e.sport.slug === "futebol" ? "1" : (e.home?.shortName ?? label);
  if (code === "AWAY") return e.sport.slug === "futebol" ? "2" : (e.away?.shortName ?? label);
  if (code === "DRAW") return "X";
  return label;
}

type Props = {
  event: EventCard;
  now: Date;
  favorite?: { initial: boolean; signedIn: boolean };
  showCompetition?: boolean;
};

export function EventRow({ event: e, now, favorite, showCompetition = false }: Props) {
  const title = eventTitle(e);
  const href = `/evento/${e.id}`;
  const market = e.kind === "MATCH" ? e.mainMarket : null;
  const suspended = market?.status === "SUSPENDED";

  return (
    <li
      className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-3 border-b border-line px-3 py-3 last:border-b-0 sm:px-4 md:grid-cols-[minmax(0,1fr)_minmax(0,21rem)_auto]"
      data-testid="event-row"
    >
      <Link
        href={href}
        className="group/ev flex min-w-0 gap-3 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="flex w-14 shrink-0 flex-col gap-0.5 pt-0.5 text-xs text-fg-muted">
          {e.status === "LIVE" ? (
            <LiveBadge eventId={e.id} clock={e.live?.clock} stacked />
          ) : (
            <time dateTime={e.startsAt.toISOString()} className="flex flex-col tabular">
              <span>{formatDayShort(e.startsAt, now)}</span>
              <span className="font-mono text-sm text-fg">{formatTime(e.startsAt)}</span>
            </time>
          )}
        </span>
        <span className="min-w-0 flex-1">
          {e.home && e.away ? (
            <span className="grid grid-cols-[1fr_auto] gap-x-3 text-base font-medium group-hover/ev:underline">
              <span className="truncate">{e.home.name}</span>
              {e.status === "LIVE" ? (
                <LiveScore
                  eventId={e.id}
                  side="home"
                  initial={e.homeScore}
                  className="text-right tabular font-mono"
                />
              ) : (
                <span className="text-right tabular font-mono">{e.homeScore ?? ""}</span>
              )}
              <span className="truncate">{e.away.name}</span>
              {e.status === "LIVE" ? (
                <LiveScore
                  eventId={e.id}
                  side="away"
                  initial={e.awayScore}
                  className="text-right tabular font-mono"
                />
              ) : (
                <span className="text-right tabular font-mono">{e.awayScore ?? ""}</span>
              )}
            </span>
          ) : (
            <span className="block truncate text-base font-medium group-hover/ev:underline">
              {e.name ?? title}
              <span className="block text-sm font-normal text-fg-muted">
                {e.runnerCount} corredores
                {e.details?.distance ? ` · ${e.details.distance} m` : ""}
              </span>
            </span>
          )}
          {showCompetition ? (
            <span className="mt-1 block truncate text-xs text-fg-muted">{e.competition.name}</span>
          ) : null}
        </span>
        <span className="sr-only">, ver todos os mercados</span>
      </Link>

      {favorite ? (
        <FavoriteButton
          entityType="EVENT"
          entityId={e.id}
          name={title}
          initial={favorite.initial}
          signedIn={favorite.signedIn}
          className="md:order-3"
        />
      ) : (
        <span className="md:order-3" />
      )}

      <div
        className={cn(
          "col-span-2 grid gap-2 md:order-2 md:col-span-1",
          market && market.selections.length === 3 ? "grid-cols-3" : "grid-cols-2",
        )}
        role="group"
        aria-label={market ? `${marketTitle(market.type, market.lineX100)}, ${title}` : undefined}
      >
        {market ? (
          market.selections.map((s) => (
            <SelectableOdd
              key={s.id}
              selectionId={s.id}
              marketId={market.id}
              eventId={e.id}
              eventName={title}
              marketTitle={marketTitle(market.type, market.lineX100)}
              label={s.label}
              shortLabel={shortLabel(s.code, s.label, e)}
              oddMilli={s.oddMilli}
              suspended={suspended}
              live={e.status === "LIVE"}
            />
          ))
        ) : e.kind === "RACE" && e.status !== "FINISHED" ? (
          <Link
            href={href}
            className="col-span-2 flex h-12 items-center justify-center rounded-sm border border-line-strong text-sm font-medium hover:border-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Ver páreo
          </Link>
        ) : (
          <span className="col-span-2 text-sm text-fg-muted md:text-right">
            {e.status === "FINISHED" ? "Encerrado" : "Sem mercado aberto"}
          </span>
        )}
      </div>
    </li>
  );
}
