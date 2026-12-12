import { Skeleton } from "@/components/ui/skeleton";
import { dayKey, formatDayHeading } from "@/lib/format";
import type { EventCard } from "@/server/catalog/queries";
import { EventRow } from "./event-row";

type Common = {
  now: Date;
  favorites?: { ids: Set<string>; signedIn: boolean };
  showCompetition?: boolean;
};

export function EventList({ events, ...rest }: Common & { events: EventCard[] }) {
  return (
    <ul className="overflow-hidden rounded-md border border-line bg-surface">
      {events.map((e) => (
        <EventRow
          key={e.id}
          event={e}
          now={rest.now}
          showCompetition={rest.showCompetition}
          favorite={
            rest.favorites
              ? { initial: rest.favorites.ids.has(e.id), signedIn: rest.favorites.signedIn }
              : undefined
          }
        />
      ))}
    </ul>
  );
}

/** Agrupa por dia (fuso de Brasília), com o dia como subtítulo. */
export function EventsByDay({
  events,
  headingLevel = 3,
  ...rest
}: Common & { events: EventCard[]; headingLevel?: 2 | 3 }) {
  const groups = new Map<string, EventCard[]>();
  for (const e of events) {
    const k = dayKey(e.startsAt);
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <div className="flex flex-col gap-6">
      {[...groups.values()].map((list) => (
        <section key={dayKey(list[0]!.startsAt)} className="flex flex-col gap-2">
          <H className="text-sm font-semibold text-fg-muted first-letter:uppercase">
            {formatDayHeading(list[0]!.startsAt, rest.now)}
          </H>
          <EventList events={list} {...rest} />
        </section>
      ))}
    </div>
  );
}

export function EventListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div
      className="overflow-hidden rounded-md border border-line bg-surface"
      role="status"
      aria-label="Carregando jogos"
    >
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="grid grid-cols-1 gap-3 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[1fr_21rem]"
        >
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-4 w-36" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        </div>
      ))}
    </div>
  );
}
