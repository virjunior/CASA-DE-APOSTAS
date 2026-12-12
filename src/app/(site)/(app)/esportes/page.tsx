import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/catalog/empty-state";
import { EventList, EventListSkeleton } from "@/components/catalog/event-list";
import { FeaturedCard } from "@/components/catalog/featured-card";
import { FeaturedStrip } from "@/components/catalog/featured-strip";
import { LiveUpcomingTabs } from "@/components/catalog/live-upcoming-tabs";
import { PageHeading, SectionHeading } from "@/components/catalog/page-heading";
import { SportChips } from "@/components/catalog/sport-chips";
import { Button } from "@/components/ui/button";
import { listLive, listSportsNow, listUpcomingBySport } from "@/server/catalog/queries";
import { getViewer } from "@/server/catalog/viewer";
import { pickFeatured } from "@/lib/featured";

export const metadata: Metadata = { title: "Esportes | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-8">
      <PageHeading title="Esportes">
        Escolha um jogo e toque na odd para montar o bilhete.
      </PageHeading>
      <Suspense fallback={null}>
        <SportChips />
      </Suspense>
      <Suspense fallback={<HomeSkeleton />}>
        <Overview />
      </Suspense>
    </main>
  );
}

async function Overview() {
  const v = await getViewer();
  const [live, sports, upcoming] = await Promise.all([
    listLive(v.now, { take: 6 }),
    listSportsNow(),
    listUpcomingBySport(v.now, 5),
  ]);
  const bySport = sports
    .map((s) => ({ sport: s, events: upcoming.get(s.slug) ?? [] }))
    .filter((s) => s.events.length > 0);
  const featured = pickFeatured([...live, ...bySport.flatMap((s) => s.events)], 6);
  return (
    <>
      {featured.length ? (
        <FeaturedStrip title="Em destaque">
          {featured.map((e) => (
            <FeaturedCard key={e.id} event={e} now={v.now} />
          ))}
        </FeaturedStrip>
      ) : null}
      <LiveUpcomingTabs
        liveCount={live.length}
        live={
          live.length ? (
            <div className="flex flex-col gap-3">
              <EventList events={live} now={v.now} favorites={v.favorites} showCompetition />
              <Button asChild variant="outline" className="self-start">
                <Link href="/ao-vivo">Todos os jogos ao vivo</Link>
              </Button>
            </div>
          ) : (
            <EmptyState title="Nenhum jogo rolando">
              O apito ainda não soou. Os próximos estão na outra aba.
            </EmptyState>
          )
        }
        upcoming={
          <div className="flex flex-col gap-8">
            {bySport.map(({ sport, events }) => (
              <section
                key={sport.slug}
                aria-labelledby={`sec-${sport.slug}`}
                className="flex flex-col gap-3"
              >
                <SectionHeading
                  href={`/esportes/${sport.slug}`}
                  linkLabel={`Tudo de ${sport.name}`}
                >
                  <span id={`sec-${sport.slug}`}>{sport.name}</span>
                </SectionHeading>
                <EventList events={events} now={v.now} favorites={v.favorites} showCompetition />
              </section>
            ))}
          </div>
        }
      />
    </>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      <EventListSkeleton rows={3} />
      <EventListSkeleton rows={5} />
    </div>
  );
}
