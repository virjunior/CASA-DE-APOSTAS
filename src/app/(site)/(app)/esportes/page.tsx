import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/catalog/empty-state";
import { EventList, EventListSkeleton } from "@/components/catalog/event-list";
import { PageHeading, SectionHeading } from "@/components/catalog/page-heading";
import { SportChips } from "@/components/catalog/sport-chips";
import { listLive, listSports, listUpcoming } from "@/server/catalog/queries";
import { getViewer } from "@/server/catalog/viewer";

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
  const [live, sports] = await Promise.all([listLive(v.now, { take: 6 }), listSports(v.now)]);
  const bySport = await Promise.all(
    sports
      .filter((s) => s.upcoming > 0)
      .map(async (s) => ({
        sport: s,
        events: await listUpcoming(v.now, { sportSlug: s.slug, take: 5 }),
      })),
  );
  return (
    <>
      <section aria-labelledby="ao-vivo" className="flex flex-col gap-3">
        <SectionHeading href="/ao-vivo" linkLabel="Todos ao vivo">
          <span id="ao-vivo">Ao vivo agora</span>
        </SectionHeading>
        {live.length ? (
          <EventList events={live} now={v.now} favorites={v.favorites} showCompetition />
        ) : (
          <EmptyState title="Nenhum jogo rolando">
            O apito ainda não soou. Os próximos estão logo abaixo.
          </EmptyState>
        )}
      </section>
      {bySport.map(({ sport, events }) => (
        <section
          key={sport.slug}
          aria-labelledby={`sec-${sport.slug}`}
          className="flex flex-col gap-3"
        >
          <SectionHeading href={`/esportes/${sport.slug}`} linkLabel={`Tudo de ${sport.name}`}>
            <span id={`sec-${sport.slug}`}>{sport.name}</span>
          </SectionHeading>
          <EventList events={events} now={v.now} favorites={v.favorites} showCompetition />
        </section>
      ))}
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
