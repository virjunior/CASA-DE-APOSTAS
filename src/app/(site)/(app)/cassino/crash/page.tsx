import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CrashGame } from "@/components/casino/crash-game";
import { PageHeading } from "@/components/catalog/page-heading";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/server/auth/session";
import { getFairState } from "@/server/casino/casino";
import { openCrash } from "@/server/casino/crash";
import { prisma } from "@/server/db/prisma";
import { playSessionStart } from "@/server/responsible/responsible";

export const metadata: Metadata = { title: "Crash | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Crash" crumbs={[{ href: "/cassino", label: "Cassino" }]}>
        O multiplicador sobe até cair; saque antes. Queda sorteada no servidor e conferível.
        Créditos fictícios.
      </PageHeading>
      <Suspense fallback={<Skeleton className="h-[32rem] w-full" />}>
        <Game />
      </Suspense>
    </main>
  );
}

async function Game() {
  await connection();
  const session = await getSession();
  if (!session)
    return (
      <SignInNeeded title="Entre para jogar">
        O crash usa os créditos fictícios da sua conta e respeita os seus limites de jogo.
      </SignInNeeded>
    );
  const userId = session.user.id;
  const now = new Date();
  // Antes do estado das sementes: encerrar a rodada que já caiu atualiza o nonce.
  const open = await openCrash(prisma, userId, now);
  const fair = await getFairState(prisma, userId);
  const started = await playSessionStart(prisma, userId, now);
  return <CrashGame fair={fair} open={open} sessionStartedAt={started?.toISOString() ?? null} />;
}
