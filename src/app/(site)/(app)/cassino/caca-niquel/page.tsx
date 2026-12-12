import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SlotGame } from "@/components/casino/slot-game";
import { PageHeading } from "@/components/catalog/page-heading";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/server/auth/session";
import { getFairState } from "@/server/casino/casino";
import { prisma } from "@/server/db/prisma";
import type { SlotOutcome } from "@/server/domain/casino/slot";
import { playSessionStart } from "@/server/responsible/responsible";

export const metadata: Metadata = { title: "Caça-níquel | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Caça-níquel" crumbs={[{ href: "/cassino", label: "Cassino" }]}>
        Três rolos, uma linha e a tabela de prêmios à mostra. Sorteio no servidor e conferível.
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
        O caça-níquel usa os créditos fictícios da sua conta e respeita os seus limites de jogo.
      </SignInNeeded>
    );
  const userId = session.user.id;
  const now = new Date();
  const fair = await getFairState(prisma, userId);
  const last = await prisma.casinoRound.findFirst({
    where: { userId, game: "SLOT" },
    orderBy: { createdAt: "desc" },
    select: { outcome: true },
  });
  const started = await playSessionStart(prisma, userId, now);
  return (
    <SlotGame
      fair={fair}
      lastStops={(last?.outcome as SlotOutcome | undefined)?.stops ?? null}
      sessionStartedAt={started?.toISOString() ?? null}
    />
  );
}
