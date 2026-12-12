import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { cn } from "cn";
import { SelectableOdd } from "@/components/bet/selectable-odd";
import { EmptyState } from "@/components/catalog/empty-state";
import { eventTitle } from "@/components/catalog/event-row";
import { FavoriteButton } from "@/components/catalog/favorite-button";
import { LiveBadge } from "@/components/catalog/live-badge";
import { PageHeading } from "@/components/catalog/page-heading";
import { LiveMarketNote } from "@/components/live/live-market-note";
import { LiveScoreboard } from "@/components/live/live-scoreboard";
import { ExoticPicker } from "@/components/race/exotic-picker";
import { RaceTrack } from "@/components/race/race-track";
import { MatchStats } from "@/components/stats/match-stats";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDayHeading, formatTime } from "@/lib/format";
import { marketTitle } from "@/lib/markets";
import { getEvent, type EventDetail, type MarketView } from "@/server/catalog/queries";
import { matchStats } from "@/server/catalog/stats";
import { getViewer } from "@/server/catalog/viewer";
import { DURATION_MIN } from "@/server/domain/events/status";

type P = PageProps<"/evento/[id]">;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { id } = await params;
  const e = await getEvent(id, new Date(0));
  return { title: e ? `${eventTitle(e.card)} | Crava Bet` : "Evento não encontrado | Crava Bet" };
}

export default function Page({ params }: P) {
  return (
    <main className="flex flex-col gap-8">
      <Suspense fallback={<EventSkeleton />}>
        {params.then(({ id }) => (
          <EventContent id={id} />
        ))}
      </Suspense>
    </main>
  );
}

async function EventContent({ id }: { id: string }) {
  const v = await getViewer();
  const detail = await getEvent(id, v.now);
  if (!detail) notFound();
  const { card: e, markets } = detail;
  const title = eventTitle(e);
  const open = markets.filter((m) => m.status === "OPEN" || m.status === "SUSPENDED");
  const stats =
    e.kind === "MATCH" && e.home && e.away
      ? await matchStats(e.competition.id, e.home, e.away, v.now, e.startsAt)
      : null;

  return (
    <>
      <PageHeading
        title={e.kind === "RACE" ? (e.name ?? title) : title}
        hideTitle={Boolean(e.home && e.away)}
        crumbs={[
          { href: "/esportes", label: "Esportes" },
          { href: `/esportes/${e.sport.slug}`, label: e.sport.name },
          { href: `/esportes/${e.sport.slug}/${e.competition.slug}`, label: e.competition.name },
        ]}
        action={
          <FavoriteButton
            entityType="EVENT"
            entityId={e.id}
            name={title}
            initial={v.favorites.ids.has(e.id)}
            signedIn={v.favorites.signedIn}
          />
        }
      >
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {e.status === "LIVE" ? <LiveBadge eventId={e.id} clock={e.live?.clock} /> : null}
          <time dateTime={e.startsAt.toISOString()} className="first-letter:uppercase">
            {formatDayHeading(e.startsAt, v.now)}, {formatTime(e.startsAt)}
          </time>
          {detailLine(e.details)}
        </span>
      </PageHeading>

      {e.home && e.away ? (
        e.live ? (
          <LiveScoreboard eventId={e.id} home={e.home.name} away={e.away.name} initial={e.live} />
        ) : (
          <Scoreboard detail={detail} />
        )
      ) : null}

      {e.kind === "RACE" && detail.raceOrder ? (
        <RaceTrack
          startsAt={e.startsAt.toISOString()}
          durationMs={DURATION_MIN.turfe * 60_000}
          order={detail.raceOrder}
          runners={detail.runners.map((r) => ({ number: r.number, horse: r.horse }))}
        />
      ) : null}

      {e.status === "FINISHED" && e.kind === "RACE" ? null : e.status === "FINISHED" ? (
        <EmptyState title="Fim de jogo">
          Este evento terminou. Os mercados estão fechados.
        </EmptyState>
      ) : e.kind === "RACE" ? (
        <>
          <RaceCard detail={detail} title={title} />
          {e.status === "SCHEDULED" ? (
            <ExoticPicker eventId={e.id} eventName={title} runners={detail.runners} />
          ) : null}
        </>
      ) : open.length ? (
        <section aria-labelledby="mercados" className="flex flex-col gap-4">
          <h2 id="mercados" className="font-display text-xl font-semibold uppercase">
            Mercados <span className="tabular text-fg-muted">{open.length}</span>
          </h2>
          {open.map((m) => (
            <MarketCard
              key={m.id}
              market={m}
              eventId={e.id}
              eventName={title}
              live={e.status === "LIVE"}
              shorten={shortener(e)}
            />
          ))}
        </section>
      ) : (
        <EmptyState title="Mercados fechados">
          Nenhum mercado aberto agora para este jogo.
        </EmptyState>
      )}

      {stats ? (
        <MatchStats stats={stats} home={e.home!.name} away={e.away!.name} now={v.now} />
      ) : null}
    </>
  );
}

function detailLine(d: Record<string, string | number> | null) {
  if (!d) return null;
  const parts = [
    d.round !== undefined ? (typeof d.round === "number" ? `${d.round}ª rodada` : d.round) : null,
    d.stage ?? null,
    d.court ?? null,
    d.bout !== undefined ? `Luta ${d.bout} · ${d.rounds} rounds` : null,
    d.distance !== undefined ? `${d.distance} m` : null,
    d.going ?? null,
  ].filter(Boolean);
  return parts.length ? <span>· {parts.join(" · ")}</span> : null;
}

function Scoreboard({ detail }: { detail: EventDetail }) {
  const e = detail.card;
  const showScore = e.homeScore !== null && e.awayScore !== null;
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-md border border-line bg-surface bg-field-grid px-4 py-6 text-center">
      <p className="font-display text-xl font-semibold uppercase sm:text-2xl">{e.home!.name}</p>
      <p
        className="tabular font-mono text-3xl font-semibold sm:text-5xl"
        aria-label={showScore ? `Placar ${e.homeScore} a ${e.awayScore}` : "Ainda sem placar"}
      >
        {showScore ? `${e.homeScore} – ${e.awayScore}` : "x"}
      </p>
      <p className="font-display text-xl font-semibold uppercase sm:text-2xl">{e.away!.name}</p>
    </div>
  );
}

/** Troca o nome do time pela sigla dentro do botão ("AMC ou empate"): nome longo cortado deixava dois botões iguais. */
function shortener(e: EventDetail["card"]) {
  return (label: string) => {
    if (label.length <= 16 || !e.home || !e.away) return label;
    return label
      .replace(e.home.name, e.home.shortName ?? e.home.name)
      .replace(e.away.name, e.away.shortName ?? e.away.name);
  };
}

function MarketCard({
  market: m,
  eventId,
  eventName,
  live,
  shorten,
}: {
  market: MarketView;
  eventId: string;
  eventName: string;
  live: boolean;
  shorten: (label: string) => string;
}) {
  const title = marketTitle(m.type, m.lineX100);
  // Nome de jogador e "por nocaute" não cabem em três colunas.
  const wide = m.type === "PLAYER_TO_SCORE" || m.type === "METHOD_OF_VICTORY";
  const cols = wide
    ? "grid-cols-1 sm:grid-cols-2"
    : m.selections.length === 3
      ? "grid-cols-3"
      : m.selections.length === 2
        ? "grid-cols-2"
        : "grid-cols-2 sm:grid-cols-3";
  return (
    <section
      aria-label={title}
      className="rounded-md border border-line bg-surface p-4"
      data-testid="market"
    >
      <h3 className="mb-3 flex items-center gap-2 font-semibold">
        {title}
        <LiveMarketNote
          eventId={eventId}
          marketId={m.id}
          suspended={m.status === "SUSPENDED"}
          live={live}
        />
      </h3>
      <div className={cn("grid gap-2", cols)}>
        {m.selections.map((s) => (
          <SelectableOdd
            key={s.id}
            selectionId={s.id}
            marketId={m.id}
            eventId={eventId}
            eventName={eventName}
            marketTitle={title}
            label={s.label}
            shortLabel={shorten(s.label)}
            oddMilli={s.oddMilli}
            suspended={m.status === "SUSPENDED"}
            live={live}
          />
        ))}
      </div>
    </section>
  );
}

function RaceCard({ detail, title }: { detail: EventDetail; title: string }) {
  const win = detail.markets.find((m) => m.type === "RACE_WIN");
  const place = detail.markets.find((m) => m.type === "RACE_PLACE");
  const byCode = (m: MarketView | undefined, n: number) =>
    m?.selections.find((s) => s.code === `RUNNER:${n}`);
  return (
    <section aria-labelledby="corredores" className="flex flex-col gap-3">
      <h2 id="corredores" className="font-display text-xl font-semibold uppercase">
        Corredores
      </h2>
      <div className="relative overflow-x-auto rounded-md border border-line bg-surface">
        <table className="w-full min-w-[38rem] text-sm">
          <caption className="sr-only">Corredores, jóqueis e odds de {title}</caption>
          <thead className="text-left text-xs text-fg-muted">
            <tr className="border-b border-line">
              <th scope="col" className="px-3 py-2">
                Nº
              </th>
              <th scope="col" className="px-3 py-2">
                Cavalo / jóquei
              </th>
              <th scope="col" className="px-3 py-2">
                Forma
              </th>
              <th scope="col" className="px-3 py-2">
                Peso
              </th>
              <th scope="col" className="w-28 px-3 py-2">
                Vencedor
              </th>
              <th scope="col" className="w-28 px-3 py-2">
                {place ? marketTitle("RACE_PLACE", place.lineX100) : "Placê"}
              </th>
            </tr>
          </thead>
          <tbody>
            {detail.runners.map((r) => {
              const w = byCode(win, r.number);
              const p = byCode(place, r.number);
              return (
                <tr key={r.id} className="border-b border-line last:border-b-0">
                  <td className="px-3 py-2 tabular font-mono">{r.number}</td>
                  <th scope="row" className="px-3 py-2 text-left font-medium">
                    {r.horse}
                    <span className="block text-xs font-normal text-fg-muted">
                      {r.jockey ?? "—"}
                    </span>
                  </th>
                  <td className="px-3 py-2 tabular font-mono text-fg-muted">{r.form ?? "—"}</td>
                  <td className="px-3 py-2 tabular font-mono text-fg-muted">
                    {r.weightKg.toLocaleString("pt-BR")} kg
                  </td>
                  <td className="px-3 py-2">
                    {w && win ? (
                      <SelectableOdd
                        selectionId={w.id}
                        marketId={win.id}
                        eventId={detail.card.id}
                        eventName={title}
                        marketTitle="Vencedor"
                        label={w.label}
                        shortLabel="Venc."
                        oddMilli={w.oddMilli}
                        suspended={win.status === "SUSPENDED" || r.scratched}
                        className="w-full"
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {p && place ? (
                      <SelectableOdd
                        selectionId={p.id}
                        marketId={place.id}
                        eventId={detail.card.id}
                        eventName={title}
                        marketTitle={marketTitle("RACE_PLACE", place.lineX100)}
                        label={p.label}
                        shortLabel="Placê"
                        oddMilli={p.oddMilli}
                        suspended={place.status === "SUSPENDED" || r.scratched}
                        className="w-full"
                      />
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function EventSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Carregando evento">
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-10 w-80" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}
