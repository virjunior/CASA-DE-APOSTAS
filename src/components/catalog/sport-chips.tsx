import Link from "next/link";
import { connection } from "next/server";
import { cn } from "cn";
import { listSports } from "@/server/catalog/queries";

/** Esportes em chips roláveis: no celular e tablet, onde o menu lateral não aparece. */
export async function SportChips({ active }: { active?: string }) {
  await connection();
  const sports = await listSports(new Date());
  return (
    <nav aria-label="Esportes" className="relative -mx-4 overflow-x-auto px-4 lg:hidden">
      <ul className="flex w-max gap-2 py-1">
        {sports.map((s) => (
          <li key={s.slug}>
            <Link
              href={`/esportes/${s.slug}`}
              aria-current={active === s.slug ? "page" : undefined}
              className={cn(
                "flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
                active === s.slug
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-line-strong hover:border-fg",
              )}
            >
              {s.name}
              {s.live > 0 ? (
                <span className="tabular text-xs">
                  {s.live}
                  <span className="sr-only"> ao vivo</span>
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
