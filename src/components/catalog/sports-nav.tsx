import Link from "next/link";
import { connection } from "next/server";
import { Skeleton } from "@/components/ui/skeleton";
import { listSports } from "@/server/catalog/queries";

/** Lista lateral de esportes (computador), com quantos estão ao vivo. */
export async function SportsNav() {
  await connection();
  const sports = await listSports(new Date());
  return (
    <nav aria-label="Esportes" className="flex flex-col gap-1">
      <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-fg-muted uppercase">
        Esportes
      </p>
      <ul className="flex flex-col">
        {sports.map((s) => (
          <li key={s.slug}>
            <Link
              href={`/esportes/${s.slug}`}
              className="flex items-center justify-between gap-2 rounded-sm px-3 py-2 text-sm hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span>{s.name}</span>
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
