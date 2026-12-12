import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PlinkoGame } from "@/components/casino/plinko-game";
import { PageHeading } from "@/components/catalog/page-heading";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/server/auth/session";
import { getFairState } from "@/server/casino/casino";
import { prisma } from "@/server/db/prisma";
import { playSessionStart } from "@/server/responsible/responsible";

export const metadata: Metadata = { title: "Plinko | Crava Bet" };

export default function Page() {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Plinko" crumbs={[{ href: "/cassino", label: "Cassino" }]}>
        A bola desce pelos pinos e cai numa casa; as pontas pagam mais. Caminho sorteado no servidor
        e conferível. Créditos fictícios.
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
        O plinko usa os créditos fictícios da sua conta e respeita os seus limites de jogo.
      </SignInNeeded>
    );
  const userId = session.user.id;
  const fair = await getFairState(prisma, userId);
  const started = await playSessionStart(prisma, userId, new Date());
  return <PlinkoGame fair={fair} sessionStartedAt={started?.toISOString() ?? null} />;
}
