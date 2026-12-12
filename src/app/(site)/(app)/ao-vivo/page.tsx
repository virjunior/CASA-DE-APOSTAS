import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/catalog/empty-state";
import { EventList, EventListSkeleton } from "@/components/catalog/event-list";
import { PageHeading, SectionHeading } from "@/components/catalog/page-heading";
import { Button } from "@/components/ui/button";
import { listLive } from "@/server/catalog/queries";
import { getViewer } from "@/server/catalog/viewer";

export const metadata: Metadata = { title: "Ao vivo | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-8">
      <PageHeading title="Ao vivo">Jogos rolando agora, separados por esporte.</PageHeading>
      <Suspense fallback={<EventListSkeleton />}>
        <LiveContent />
      </Suspense>
    </main>
  );
}

async function LiveContent() {
  const v = await getViewer();
  const live = await listLive(v.now);
  if (!live.length) {
    return (
      <EmptyState
        title="Nenhum jogo rolando"
        action={
          <Button asChild variant="outline">
            <Link href="/esportes">Ver próximos jogos</Link>
          </Button>
        }
      >
        Silêncio no estádio. Assim que um jogo começar, ele aparece aqui.
      </EmptyState>
    );
  }
  const groups = new Map<string, typeof live>();
  for (const e of live) groups.set(e.sport.name, [...(groups.get(e.sport.name) ?? []), e]);
  return (
    <>
      {[...groups.entries()].map(([sport, events]) => (
        <section key={sport} aria-label={sport} className="flex flex-col gap-3">
          <SectionHeading>
            {sport} <span className="tabular text-fg-muted">{events.length}</span>
          </SectionHeading>
          <EventList events={events} now={v.now} favorites={v.favorites} showCompetition />
        </section>
      ))}
    </>
  );
}
