"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "cn";
import { NAV_ITEMS } from "./nav-items";

/** Navegação do topo, a partir do tablet. No celular quem navega é a barra de abas. */
export function MainNav() {
  // usePathname em rota dinâmica precisa de Suspense (cacheComponents); o fallback é a mesma barra sem destaque.
  return (
    <Suspense fallback={<MainNavLinks path="" />}>
      <ActiveMainNav />
    </Suspense>
  );
}

function ActiveMainNav() {
  return <MainNavLinks path={usePathname()} />;
}

function MainNavLinks({ path }: { path: string }) {
  return (
    <nav aria-label="Principal" className="hidden items-center gap-1 md:flex">
      {NAV_ITEMS.map((item) => {
        const active = item.match(path);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-sm px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              active
                ? "text-fg underline decoration-acid-ink decoration-2 underline-offset-8"
                : "text-fg-muted hover:text-fg",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Barra de abas fixa embaixo, só no celular. */
export function TabBar({ extra }: { extra?: React.ReactNode }) {
  return (
    <Suspense fallback={<TabBarLinks path="" extra={extra} />}>
      <ActiveTabBar extra={extra} />
    </Suspense>
  );
}

function ActiveTabBar({ extra }: { extra?: React.ReactNode }) {
  return <TabBarLinks path={usePathname()} extra={extra} />;
}

function TabBarLinks({ path, extra }: { path: string; extra?: React.ReactNode }) {
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-md items-stretch justify-around">
        {NAV_ITEMS.map((item) => {
          const active = item.match(path);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                  active ? "text-fg" : "text-fg-muted",
                )}
              >
                <Icon aria-hidden className={cn("size-5", active && "text-acid-ink")} />
                {item.label}
              </Link>
            </li>
          );
        })}
        {extra}
      </ul>
    </nav>
  );
}
