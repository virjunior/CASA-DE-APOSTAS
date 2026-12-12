import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BlackjackGame } from "@/components/casino/blackjack-game";
import { PageHeading } from "@/components/catalog/page-heading";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/server/auth/session";
import { openBlackjack } from "@/server/casino/blackjack";
import { getFairState } from "@/server/casino/casino";
import { prisma } from "@/server/db/prisma";
import { playSessionStart } from "@/server/responsible/responsible";

export const metadata: Metadata = { title: "Blackjack | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Blackjack" crumbs={[{ href: "/cassino", label: "Cassino" }]}>
        Contra a banca, até 21. Cartas sorteadas no servidor e conferíveis. Créditos fictícios.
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
        O blackjack usa os créditos fictícios da sua conta e respeita os seus limites de jogo.
      </SignInNeeded>
    );
  const userId = session.user.id;
  const now = new Date();
  // Em sequência: o `prisma dev` tem uma conexão só.
  const fair = await getFairState(prisma, userId);
  const open = await openBlackjack(prisma, userId);
  const started = await playSessionStart(prisma, userId, now);
  return (
    <BlackjackGame fair={fair} open={open} sessionStartedAt={started?.toISOString() ?? null} />
  );
}
