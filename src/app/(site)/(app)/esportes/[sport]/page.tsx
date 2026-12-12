import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptyState } from "@/components/catalog/empty-state";
import { EventList, EventListSkeleton, EventsByDay } from "@/components/catalog/event-list";
import { FavoriteButton } from "@/components/catalog/favorite-button";
import { FeaturedCard } from "@/components/catalog/featured-card";
import { FeaturedStrip } from "@/components/catalog/featured-strip";
import { LiveUpcomingTabs } from "@/components/catalog/live-upcoming-tabs";
import { PageHeading } from "@/components/catalog/page-heading";
import { SportChips } from "@/components/catalog/sport-chips";
import { Skeleton } from "@/components/ui/skeleton";
import { getSport, listLive, listUpcoming } from "@/server/catalog/queries";
import { getViewer } from "@/server/catalog/viewer";
import { pickFeatured } from "@/lib/featured";

export async function generateMetadata({
  params,
}: PageProps<"/esportes/[sport]">): Promise<Metadata> {
  const { sport } = await params;
  const s = await getSport(sport);
  return { title: s ? `${s.name} | Crava Bet` : "Esporte não encontrado | Crava Bet" };
}

export default function Page({ params }: PageProps<"/esportes/[sport]">) {
  return (
    <main className="flex flex-col gap-8">
      <Suspense fallback={<Skeleton className="h-10 w-48" />}>
        {params.then(({ sport }) => (
          <SportChips active={sport} />
        ))}
      </Suspense>
      <Suspense fallback={<SportSkeleton />}>
        {params.then(({ sport }) => (
          <SportContent slug={sport} />
        ))}
      </Suspense>
    </main>
  );
}

async function SportContent({ slug }: { slug: string }) {
  const [v, sport] = await Promise.all([getViewer(), getSport(slug)]);
  if (!sport) notFound();
  const [live, upcoming] = await Promise.all([
    listLive(v.now, { sportSlug: slug }),
    listUpcoming(v.now, { sportSlug: slug, take: UPCOMING_TAKE }),
  ]);
  const isRace = sport.kind === "RACING";
  const featured = isRace ? [] : pickFeatured([...live, ...upcoming], 6);

  return (
    <>
      <PageHeading title={sport.name} crumbs={[{ href: "/esportes", label: "Esportes" }]} />

      {featured.length > 1 ? (
        <FeaturedStrip title={`Destaques de ${sport.name}`}>
          {featured.map((e) => (
            <FeaturedCard key={e.id} event={e} now={v.now} />
          ))}
        </FeaturedStrip>
      ) : null}

      <section aria-labelledby="comps" className="flex flex-col gap-3">
        <h2 id="comps" className="sr-only">
          {isRace ? "Hipódromos" : "Competições"}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {sport.competitions.map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-1 rounded-md border border-line bg-surface pr-1"
            >
              <Link
                href={`/esportes/${slug}/${c.slug}`}
                className="flex min-w-0 flex-1 flex-col rounded-md px-4 py-3 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="truncate font-medium">{c.name}</span>
                <span className="text-xs text-fg-muted">
                  {c.country ? countryName(c.country) : "Internacional"}
                </span>
              </Link>
              <FavoriteButton
                entityType="COMPETITION"
                entityId={c.id}
                name={c.name}
                initial={v.favorites.competitionIds.has(c.id)}
                signedIn={v.favorites.signedIn}
              />
            </li>
          ))}
        </ul>
      </section>

      <LiveUpcomingTabs
        liveCount={live.length}
        upcomingLabel={isRace ? "Próximos páreos" : "Próximos"}
        live={
          live.length ? (
            <EventList events={live} now={v.now} favorites={v.favorites} showCompetition />
          ) : (
            <EmptyState title="Nada rolando agora">
              Nenhum {isRace ? "páreo" : "jogo"} de {sport.name} em andamento. Veja os próximos.
            </EmptyState>
          )
        }
        upcoming={
          upcoming.length ? (
            <>
              <EventsByDay events={upcoming} now={v.now} favorites={v.favorites} showCompetition />
              {upcoming.length === UPCOMING_TAKE ? (
                <p className="text-sm text-fg-muted">
                  Estes são os {UPCOMING_TAKE} próximos.{" "}
                  <a
                    href="#comps"
                    className="rounded-sm text-fg underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    Escolha {isRace ? "um hipódromo" : "uma competição"}
                  </a>{" "}
                  para ver o calendário inteiro.
                </p>
              ) : null}
            </>
          ) : (
            <EmptyState title="Calendário vazio">
              Nada marcado por enquanto. Volte mais tarde.
            </EmptyState>
          )
        }
      />
    </>
  );
}

/** Teto da lista do esporte: com 60, a página passava de 2.500 elementos no celular (Lighthouse, D36). */
const UPCOMING_TAKE = 30;

const regionNames = new Intl.DisplayNames(["pt-BR"], { type: "region" });
function countryName(code: string) {
  // Subdivisão (só a Inglaterra, da Premier League): o Intl só conhece país.
  if (code === "GB-ENG") return "Inglaterra";
  return regionNames.of(code) ?? code;
}

function SportSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-10 w-48" />
      <div className="grid gap-2 sm:grid-cols-2">
        <Skeleton className="h-16" />
        <Skeleton className="h-16" />
      </div>
      <EventListSkeleton />
    </div>
  );
}
