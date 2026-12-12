import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { cn } from "cn";
import { EmptyState } from "@/components/catalog/empty-state";
import { PageHeading } from "@/components/catalog/page-heading";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { MarkAllRead } from "@/components/notifications/mark-all-read";
import { Skeleton } from "@/components/ui/skeleton";
import { formatKickoff } from "@/lib/format";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import { listNotifications } from "@/server/notifications/notifications";

export const metadata: Metadata = { title: "Notificações | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Notificações">Apostas resolvidas, limites e avisos da conta.</PageHeading>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <List />
      </Suspense>
    </main>
  );
}

async function List() {
  await connection();
  const session = await getSession();
  if (!session) {
    return (
      <SignInNeeded title="Entre para ver suas notificações">
        Avisamos quando uma aposta é resolvida ou quando um limite é atingido.
      </SignInNeeded>
    );
  }
  const now = new Date();
  const items = await listNotifications(prisma, session.user.id);
  if (!items.length)
    return (
      <EmptyState title="Nada por aqui">
        Quando uma aposta for resolvida, o aviso aparece aqui.
      </EmptyState>
    );
  const unread = items.filter((n) => !n.readAt).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-fg-muted" data-testid="unread-summary">
          {unread ? `${unread} não ${unread === 1 ? "lida" : "lidas"}` : "Tudo lido"}
        </p>
        {unread ? <MarkAllRead /> : null}
      </div>
      <ul className="rounded-md border border-line" aria-label="Notificações">
        {items.map((n) => (
          <li
            key={n.id}
            className="flex gap-3 border-b border-line px-4 py-3 last:border-b-0"
            data-testid="notification"
          >
            <span
              aria-hidden
              className={cn(
                "mt-2 size-2 shrink-0 rounded-full",
                n.readAt ? "bg-transparent" : "bg-acid-ink",
              )}
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="font-medium">
                {n.readAt ? null : <span className="sr-only">Não lida: </span>}
                {n.href ? (
                  <Link
                    href={n.href}
                    className="hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {n.title}
                  </Link>
                ) : (
                  n.title
                )}
              </p>
              <p className="text-sm text-fg-muted">{n.body}</p>
              <p className="text-xs text-fg-muted">
                <time dateTime={n.createdAt.toISOString()}>{formatKickoff(n.createdAt, now)}</time>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
