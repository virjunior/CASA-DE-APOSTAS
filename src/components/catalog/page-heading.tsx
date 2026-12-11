import Link from "next/link";
import type { ReactNode } from "react";

export type Crumb = { href: string; label: string };

export function PageHeading({
  title,
  crumbs,
  children,
  action,
  hideTitle = false,
}: {
  title: string;
  /** Título só para leitor de tela, quando a tela já mostra o nome de outro jeito (placar). */
  hideTitle?: boolean;
  crumbs?: Crumb[];
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        {crumbs?.length ? (
          <nav aria-label="Você está em">
            <ol className="flex flex-wrap items-center gap-1 text-sm text-fg-muted">
              {crumbs.map((c, i) => (
                <li key={c.href} className="flex items-center gap-1">
                  {i > 0 ? <span aria-hidden>/</span> : null}
                  <Link
                    href={c.href}
                    className="rounded-xs hover:text-fg hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {c.label}
                  </Link>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
        {hideTitle ? action : null}
      </div>
      {hideTitle ? (
        <h1 className="sr-only">{title}</h1>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold uppercase sm:text-4xl">{title}</h1>
          {action}
        </div>
      )}
      {children ? <div className="text-fg-muted">{children}</div> : null}
    </header>
  );
}

export function SectionHeading({
  children,
  href,
  linkLabel,
}: {
  children: ReactNode;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-display text-xl font-semibold uppercase">{children}</h2>
      {href ? (
        <Link
          href={href}
          className="rounded-xs text-sm font-medium text-acid-ink hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {linkLabel ?? "Ver tudo"}
        </Link>
      ) : null}
    </div>
  );
}
