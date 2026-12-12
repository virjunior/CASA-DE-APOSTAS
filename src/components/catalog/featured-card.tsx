import Link from "next/link";
import { SelectableOdd } from "@/components/bet/selectable-odd";
import { LiveScore } from "@/components/live/live-score";
import { formatKickoff } from "@/lib/format";
import { marketTitle } from "@/lib/markets";
import type { EventCard } from "@/server/catalog/queries";
import { eventTitle, shortLabel } from "./event-row";
import { LiveBadge } from "./live-badge";

/** Card da faixa de destaques: horário ou "ao vivo", os dois lados em letra grande e as odds do mercado principal. */
export function FeaturedCard({ event: e, now }: { event: EventCard; now: Date }) {
  const market = e.mainMarket;
  if (!market || !e.home || !e.away) return null;
  const title = eventTitle(e);
  const live = e.status === "LIVE";
  const mTitle = marketTitle(market.type, market.lineX100);

  return (
    <li
      className="flex w-[min(19rem,80vw)] shrink-0 snap-start flex-col gap-4 rounded-lg border border-line-strong bg-surface/90 p-4 backdrop-blur-sm"
      data-testid="featured-card"
    >
      <Link
        href={`/evento/${e.id}`}
        className="group/ft flex min-w-0 flex-col gap-3 rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
      >
        <span className="flex items-center justify-between gap-2 text-xs text-fg-muted">
          {live ? (
            <span className="shrink-0 whitespace-nowrap">
              <LiveBadge eventId={e.id} clock={e.live?.clock} />
            </span>
          ) : (
            <time
              dateTime={e.startsAt.toISOString()}
              className="rounded-xs bg-surface-2 px-1.5 py-0.5 tabular font-medium text-fg"
            >
              {formatKickoff(e.startsAt, now)}
            </time>
          )}
          <span className="truncate">{e.competition.name}</span>
        </span>
        <span className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 font-display text-lg leading-tight font-semibold uppercase group-hover/ft:underline">
          <span className="truncate">{e.home.name}</span>
          {live ? (
            <LiveScore
              eventId={e.id}
              side="home"
              initial={e.homeScore}
              className="tabular font-mono text-base"
            />
          ) : (
            <span />
          )}
          <span className="truncate">{e.away.name}</span>
          {live ? (
            <LiveScore
              eventId={e.id}
              side="away"
              initial={e.awayScore}
              className="tabular font-mono text-base"
            />
          ) : (
            <span />
          )}
        </span>
        <span className="sr-only">, ver todos os mercados</span>
      </Link>

      <div
        role="group"
        aria-label={`${mTitle}, ${title}`}
        className={
          market.selections.length === 3 ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"
        }
      >
        {market.selections.map((s) => (
          <SelectableOdd
            key={s.id}
            selectionId={s.id}
            marketId={market.id}
            eventId={e.id}
            eventName={title}
            marketTitle={mTitle}
            label={s.label}
            shortLabel={shortLabel(s.code, s.label, e)}
            oddMilli={s.oddMilli}
            suspended={market.status === "SUSPENDED"}
            live={live}
          />
        ))}
      </div>
    </li>
  );
}
