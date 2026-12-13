import { Bell } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCredits } from "@/lib/format";
import { prisma } from "@/server/db/prisma";
import { getSession } from "@/server/auth/session";
import { settleDue } from "@/server/betting/settle";
import { unreadCount } from "@/server/notifications/notifications";
import { getBalanceCents } from "@/server/wallet/wallet";
import { MainNav } from "./main-nav";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-5">
        <div className="flex items-center gap-6">
          <Link href="/" aria-label="Crava Bet, início" className="rounded-sm">
            <Logo wordmarkClassName="max-[399px]:hidden" />
          </Link>
          <MainNav />
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <Suspense fallback={<Skeleton className="h-9 w-36" />}>
            <AccountArea />
          </Suspense>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

async function AccountArea() {
  const session = await getSession();
  if (!session) {
    return (
      <nav aria-label="Conta" className="flex items-center gap-0.5 sm:gap-1">
        <Button asChild variant="ghost" size="sm">
          <Link href="/entrar">Entrar</Link>
        </Button>
        <Button asChild size="sm">
          <Link href="/cadastro">Criar conta</Link>
        </Button>
      </nav>
    );
  }
  await connection();
  // Liquida o que já acabou antes de mostrar o saldo: sem cron no dev, é aqui que o prêmio cai.
  await settleDue(prisma, new Date(), { userId: session.user.id }).catch((e: unknown) =>
    console.error("[liquidação]", e instanceof Error ? e.name + ": " + e.message : "erro"),
  );
  const [balance, unread] = await Promise.all([
    getBalanceCents(prisma, session.user.id),
    unreadCount(prisma, session.user.id),
  ]);
  return (
    <div className="flex items-center gap-1 sm:gap-3">
      <Link
        href="/notificacoes"
        aria-label={
          unread ? `Notificações, ${unread} não ${unread === 1 ? "lida" : "lidas"}` : "Notificações"
        }
        className="relative flex size-11 items-center justify-center rounded-md hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-testid="notification-bell"
      >
        <Bell aria-hidden className="size-5" />
        {unread ? (
          <span
            aria-hidden
            className="absolute top-1 right-1 flex min-w-4.5 items-center justify-center rounded-full bg-primary px-1 tabular font-mono text-[11px] leading-4.5 font-semibold text-primary-foreground"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </Link>
      <Link
        href="/extrato"
        className="flex flex-col items-end rounded-sm leading-tight hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="text-xs text-fg-muted">Saldo</span>
        <span className="tabular font-mono text-base font-medium" data-testid="balance">
          {formatCredits(balance)}
          <span className="sr-only"> créditos</span>
        </span>
        <span className="sr-only">, ver extrato</span>
      </Link>
      {session.user.role === "ADMIN" ? (
        <Link
          href="/admin"
          className="hidden rounded-sm px-2 py-2 text-sm font-medium text-fg-muted hover:text-fg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:block"
        >
          Admin
        </Link>
      ) : null}
      <SignOutButton />
    </div>
  );
}
