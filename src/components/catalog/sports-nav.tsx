import { Spade, Star } from "lucide-react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { prisma } from "@/server/db/prisma";
import { listSportsNow } from "@/server/catalog/queries";
import { getViewer } from "@/server/catalog/viewer";
import { SportIcon } from "./sport-icon";

const item =
  "flex items-center gap-2 rounded-sm px-3 py-2 text-sm hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";
const heading = "px-3 pb-1 text-xs font-semibold tracking-wide text-fg-muted uppercase";

/** Menu lateral (computador): competições favoritas no topo, esportes com ícone e contagem, cassino no fim. */
export async function SportsNav() {
  const v = await getViewer();
  const [sports, favComps] = await Promise.all([
    listSportsNow(),
    v.favoriteCompetitionIds.length
      ? prisma.competition.findMany({
          where: { id: { in: v.favoriteCompetitionIds } },
          select: { id: true, slug: true, name: true, sport: { select: { slug: true } } },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);
  return (
    <nav aria-label="Esportes" className="flex flex-col gap-5">
      {favComps.length ? (
        <div className="flex flex-col gap-1">
          <p className={heading}>Minhas competições</p>
          <ul className="flex flex-col">
            {favComps.map((c) => (
              <li key={c.id}>
                <Link href={`/esportes/${c.sport.slug}/${c.slug}`} className={item}>
                  <Star aria-hidden className="size-4 shrink-0 fill-current text-acid-ink" />
                  <span className="truncate">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <p className={heading}>Esportes</p>
        <ul className="flex flex-col">
          {sports.map((s) => (
            <li key={s.slug}>
              <Link href={`/esportes/${s.slug}`} className={item}>
                <SportIcon slug={s.slug} className="text-fg-muted" />
                <span className="flex-1">{s.name}</span>
                {s.live > 0 ? (
                  <span className="rounded-xs bg-down/15 px-1.5 tabular text-xs font-semibold text-fg">
                    {s.live}
                    <span className="sr-only"> ao vivo</span>
                  </span>
                ) : (
                  <span className="tabular text-xs text-fg-muted">
                    {s.upcoming}
                    <span className="sr-only"> próximos</span>
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-1">
        <p className={heading}>Cassino</p>
        <Link href="/cassino" className={item}>
          <Spade aria-hidden className="size-4 shrink-0 text-fg-muted" />
          <span className="flex-1">Jogos de mesa</span>
          <span className="text-xs text-fg-muted">roleta e 21</span>
        </Link>
      </div>
    </nav>
  );
}

export function SportsNavSkeleton() {
  return (
    <div className="flex flex-col gap-2 px-3" role="status" aria-label="Carregando esportes">
      {Array.from({ length: 7 }, (_, i) => (
        <Skeleton key={i} className="h-6 w-full" />
      ))}
    </div>
  );
}
