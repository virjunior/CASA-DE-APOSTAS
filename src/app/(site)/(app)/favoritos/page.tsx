import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/catalog/empty-state";
import { EventList, EventListSkeleton } from "@/components/catalog/event-list";
import { PageHeading, SectionHeading } from "@/components/catalog/page-heading";
import { Button } from "@/components/ui/button";
import { prisma } from "@/server/db/prisma";
import { listByIds, listUpcoming } from "@/server/catalog/queries";
import { getViewer } from "@/server/catalog/viewer";

export const metadata: Metadata = { title: "Favoritos | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-8">
      <PageHeading title="Favoritos">
        Jogos e competições que você marcou com a estrela.
      </PageHeading>
      <Suspense fallback={<EventListSkeleton rows={3} />}>
        <FavoritesContent />
      </Suspense>
    </main>
  );
}

async function FavoritesContent() {
  const v = await getViewer();
  if (!v.session) {
    return (
      <EmptyState
        title="Entre para guardar favoritos"
        action={
          <Button asChild>
            <Link href="/entrar">Entrar</Link>
          </Button>
        }
      >
        Com uma conta, a estrela guarda jogos e competições para achar rápido depois.
      </EmptyState>
    );
  }
  const [events, comps] = await Promise.all([
    listByIds(v.now, v.favoriteEventIds),
    prisma.competition.findMany({
      where: { id: { in: v.favoriteCompetitionIds } },
      include: { sport: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const compEvents = await Promise.all(
    comps.map(async (c) => ({
      comp: c,
      events: await listUpcoming(v.now, { competitionId: c.id, take: 5 }),
    })),
  );
  // Jogo já encerrado sai da lista de favoritos visível (continua guardado, sem incomodar).
  const active = events.filter((e) => e.status !== "FINISHED");

  if (!active.length && !comps.length) {
    return (
      <EmptyState
        title="Nenhuma estrela ainda"
        action={
          <Button asChild variant="outline">
            <Link href="/esportes">Explorar esportes</Link>
          </Button>
        }
      >
        Toque na estrela de um jogo ou de uma competição e ele aparece aqui.
      </EmptyState>
    );
  }

  return (
    <>
      {active.length ? (
        <section aria-labelledby="fav-jogos" className="flex flex-col gap-3">
          <SectionHeading>
            <span id="fav-jogos">Jogos</span>
          </SectionHeading>
          <EventList events={active} now={v.now} favorites={v.favorites} showCompetition />
        </section>
      ) : null}
      {compEvents.map(({ comp, events: list }) => (
        <section key={comp.id} aria-label={comp.name} className="flex flex-col gap-3">
          <SectionHeading
            href={`/esportes/${comp.sport.slug}/${comp.slug}`}
            linkLabel="Ver competição"
          >
            {comp.name}
          </SectionHeading>
          {list.length ? (
            <EventList events={list} now={v.now} favorites={v.favorites} />
          ) : (
            <p className="text-fg-muted">Sem jogos marcados nesta competição.</p>
          )}
        </section>
      ))}
    </>
  );
}
