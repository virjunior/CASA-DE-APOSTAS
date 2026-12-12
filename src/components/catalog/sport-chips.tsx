import { Spade } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { cn } from "cn";
import { listSportsNow } from "@/server/catalog/queries";
import { SportIcon } from "./sport-icon";

const chip =
  "flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none";
const idle = "border-line-strong hover:border-fg";
const on = "border-primary bg-primary text-primary-foreground";

/**
 * Faixa de esportes com ícone, rolagem lateral. "Todos" volta à central; "Cassino" é a porta de entrada da 16c.
 * `active` é o slug do esporte aberto; sem ele, "Todos" fica marcado.
 */
export async function SportChips({ active }: { active?: string }) {
  await connection();
  const sports = await listSportsNow();
  return (
    <nav
      aria-label="Atalhos de esportes"
      className="relative -mx-4 scrollbar-none overflow-x-auto px-4 sm:-mx-5 sm:px-5 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
    >
      <ul className="flex w-max gap-2 py-1">
        <li>
          <Link
            href="/esportes"
            aria-current={active ? undefined : "page"}
            className={cn(chip, active ? idle : on)}
          >
            Todos
          </Link>
        </li>
        {sports.map((s) => (
          <li key={s.slug}>
            <Link
              href={`/esportes/${s.slug}`}
              aria-current={active === s.slug ? "page" : undefined}
              className={cn(chip, active === s.slug ? on : idle)}
            >
              <SportIcon slug={s.slug} />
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
        <li>
          <Link href="/cassino" className={cn(chip, idle)}>
            <Spade aria-hidden className="size-4 shrink-0" />
            Cassino
          </Link>
        </li>
      </ul>
    </nav>
  );
}
