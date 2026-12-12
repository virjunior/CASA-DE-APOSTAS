import Link from "next/link";
import { cn } from "cn";

export type ChipOption = { value: string; label: string };

/**
 * Filtro em chips que são links (funciona sem JavaScript e o endereço guarda o filtro). O valor padrão sai da URL.
 */
export function FilterChips({
  label,
  param,
  options,
  current,
  params,
  defaultValue,
  basePath,
}: {
  label: string;
  param: string;
  options: readonly ChipOption[];
  current: string;
  params: Record<string, string>;
  defaultValue: string;
  basePath: string;
}) {
  const hrefFor = (value: string) => {
    const next = new URLSearchParams(params);
    if (value === defaultValue) next.delete(param);
    else next.set(param, value);
    next.delete("limite");
    const qs = next.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return (
    <nav aria-label={label} className="relative -mx-4 [scrollbar-width:none] overflow-x-auto px-4">
      <ul className="flex w-max gap-2 py-1">
        {options.map((o) => {
          const active = o.value === current;
          return (
            <li key={o.value}>
              <Link
                href={hrefFor(o.value)}
                aria-current={active ? "page" : undefined}
                scroll={false}
                className={cn(
                  "flex h-9 items-center rounded-full border px-3.5 text-sm font-medium whitespace-nowrap focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-line-strong hover:border-fg",
                )}
              >
                {o.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Lê um parâmetro da URL aceitando só valores conhecidos. */
export function pickParam<T extends string>(
  value: string | string[] | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  const v = Array.isArray(value) ? value[0] : value;
  return (allowed as readonly string[]).includes(v ?? "") ? (v as T) : fallback;
}

/** "limite" da URL: de 20 em 20, até 200. */
export function pickLimit(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n >= 20 && n <= 200 ? n : 20;
}
