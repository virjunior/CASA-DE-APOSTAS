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
import { getBalanceCents } from "@/server/wallet/wallet";
import { MainNav } from "./main-nav";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-5">
        <div className="flex items-center gap-6">
          <Link href="/" aria-label="PULSO, início" className="rounded-sm">
            <Logo />
          </Link>
          <MainNav />
        </div>
        <div className="flex items-center gap-2">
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
      <nav aria-label="Conta" className="flex items-center gap-1">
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
    console.error("[liquidação]", e),
  );
  const balance = await getBalanceCents(prisma, session.user.id);
  return (
    <div className="flex items-center gap-3">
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
      <SignOutButton />
    </div>
  );
}
