import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { RouletteGame } from "@/components/casino/roulette-game";
import { PageHeading } from "@/components/catalog/page-heading";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/server/auth/session";
import { getFairState, recentRounds } from "@/server/casino/casino";
import { prisma } from "@/server/db/prisma";
import { playSessionStart } from "@/server/responsible/responsible";

export const metadata: Metadata = { title: "Roleta europeia | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Roleta europeia" crumbs={[{ href: "/cassino", label: "Cassino" }]}>
        Um zero só, sorteio no servidor e resultado que dá para conferir. Créditos fictícios.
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
        A roleta usa os créditos fictícios da sua conta e respeita os seus limites de jogo.
      </SignInNeeded>
    );
  const userId = session.user.id;
  const now = new Date();
  const fair = await getFairState(prisma, userId);
  const recent = await recentRounds(prisma, userId, "ROULETTE");
  const started = await playSessionStart(prisma, userId, now);
  return (
    <RouletteGame
      fair={fair}
      recent={recent.map((r) => (r.outcome as { pocket: number }).pocket)}
      sessionStartedAt={started?.toISOString() ?? null}
    />
  );
}
