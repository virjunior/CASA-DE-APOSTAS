import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { MinesGame } from "@/components/casino/mines-game";
import { PageHeading } from "@/components/catalog/page-heading";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/server/auth/session";
import { getFairState } from "@/server/casino/casino";
import { openMines } from "@/server/casino/mines";
import { prisma } from "@/server/db/prisma";
import { playSessionStart } from "@/server/responsible/responsible";

export const metadata: Metadata = { title: "Mines | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Mines" crumbs={[{ href: "/cassino", label: "Cassino" }]}>
        Abra casas sem achar mina; o prêmio cresce a cada acerto. Minas sorteadas no servidor e
        conferíveis. Créditos fictícios.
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
        O mines usa os créditos fictícios da sua conta e respeita os seus limites de jogo.
      </SignInNeeded>
    );
  const userId = session.user.id;
  const now = new Date();
  const fair = await getFairState(prisma, userId);
  const open = await openMines(prisma, userId);
  const started = await playSessionStart(prisma, userId, now);
  return <MinesGame fair={fair} open={open} sessionStartedAt={started?.toISOString() ?? null} />;
}
