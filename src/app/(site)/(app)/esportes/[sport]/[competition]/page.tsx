import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/catalog/empty-state";
import { EventList, EventListSkeleton, EventsByDay } from "@/components/catalog/event-list";
import { FavoriteButton } from "@/components/catalog/favorite-button";
import { PageHeading, SectionHeading } from "@/components/catalog/page-heading";
import { StandingsTable } from "@/components/stats/standings-table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCompetition,
  listLive,
  listRecentResults,
  listUpcoming,
} from "@/server/catalog/queries";
import { competitionTable } from "@/server/catalog/stats";
import { getViewer } from "@/server/catalog/viewer";

type P = PageProps<"/esportes/[sport]/[competition]">;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { sport, competition } = await params;
  const c = await getCompetition(sport, competition);
  return { title: c ? `${c.name} | Crava Bet` : "Competição não encontrada | Crava Bet" };
}

export default function Page({ params }: P) {
  return (
    <main className="flex flex-col gap-8">
      <Suspense
        fallback={
          <div className="flex flex-col gap-6">
            <Skeleton className="h-10 w-64" />
            <EventListSkeleton />
          </div>
        }
      >
        {params.then((p) => (
          <CompetitionContent sportSlug={p.sport} slug={p.competition} />
        ))}
      </Suspense>
    </main>
  );
}

async function CompetitionContent({ sportSlug, slug }: { sportSlug: string; slug: string }) {
  const [v, comp] = await Promise.all([getViewer(), getCompetition(sportSlug, slug)]);
  if (!comp) notFound();
  const [live, upcoming, results, table] = await Promise.all([
    listLive(v.now, { sportSlug }).then((l) => l.filter((e) => e.competition.id === comp.id)),
    listUpcoming(v.now, { competitionId: comp.id, take: 80 }),
    listRecentResults(v.now, comp.id, 10),
    competitionTable(comp.id, sportSlug, v.now),
  ]);

  return (
    <>
      <PageHeading
        title={comp.name}
        crumbs={[
          { href: "/esportes", label: "Esportes" },
          { href: `/esportes/${sportSlug}`, label: comp.sport.name },
        ]}
        action={
          <FavoriteButton
            entityType="COMPETITION"
            entityId={comp.id}
            name={comp.name}
            initial={v.favorites.competitionIds.has(comp.id)}
            signedIn={v.favorites.signedIn}
          />
        }
      />

      {live.length ? (
        <section aria-labelledby="live" className="flex flex-col gap-3">
          <SectionHeading>
            <span id="live">Ao vivo</span>
          </SectionHeading>
          <EventList events={live} now={v.now} favorites={v.favorites} />
        </section>
      ) : null}

      <section aria-labelledby="next" className="flex flex-col gap-3">
        <SectionHeading>
          <span id="next">Próximos</span>
        </SectionHeading>
        {upcoming.length ? (
          <EventsByDay events={upcoming} now={v.now} favorites={v.favorites} />
        ) : (
          <EmptyState title="Sem jogos marcados">
            A tabela desta competição está parada por enquanto.
          </EmptyState>
        )}
      </section>

      {table ? (
        <section aria-labelledby="tabela" className="flex flex-col gap-3">
          <SectionHeading>
            <span id="tabela">Tabela</span>
          </SectionHeading>
          <StandingsTable table={table} caption={`Classificação: ${comp.name}`} />
        </section>
      ) : null}

      {results.length ? (
        <section aria-labelledby="results" className="flex flex-col gap-3">
          <SectionHeading>
            <span id="results">Resultados recentes</span>
          </SectionHeading>
          <EventList events={results} now={v.now} />
        </section>
      ) : null}
    </>
  );
}
