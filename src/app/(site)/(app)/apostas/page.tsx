import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/components/catalog/empty-state";
import { PageHeading } from "@/components/catalog/page-heading";
import { AccountTabs } from "@/components/history/account-tabs";
import { BetCard } from "@/components/history/bet-card";
import { PageAnnouncer } from "@/components/history/page-announcer";
import { FilterChips, pickLimit, pickParam } from "@/components/history/filter-chips";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/server/auth/session";
import {
  BET_KIND_FILTERS,
  BET_STATUS_FILTERS,
  listBets,
  PERIOD_FILTERS,
} from "@/server/betting/history";
import { settleDue } from "@/server/betting/settle";
import { prisma } from "@/server/db/prisma";

export const metadata: Metadata = { title: "Minhas apostas | Crava Bet" };

type Search = Record<string, string | string[] | undefined>;

export default function Page({ searchParams }: PageProps<"/apostas">) {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Minhas apostas" />
      <AccountTabs active="apostas" />
      <PageAnnouncer>
        <Suspense fallback={<HistorySkeleton />}>
          {searchParams.then((sp) => (
            <BetsContent search={sp} />
          ))}
        </Suspense>
      </PageAnnouncer>
    </main>
  );
}

const STATUS_OPTIONS = [
  { value: "abertas", label: "Em aberto" },
  { value: "resolvidas", label: "Resolvidas" },
  { value: "todas", label: "Todas" },
];
const KIND_OPTIONS = [
  { value: "todos", label: "Todos os tipos" },
  { value: "simples", label: "Simples" },
  { value: "multipla", label: "Múltiplas" },
  { value: "sistema", label: "Sistemas" },
  { value: "criar", label: "Criar aposta" },
];
const PERIOD_OPTIONS = [
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "tudo", label: "Tudo" },
];

async function BetsContent({ search }: { search: Search }) {
  await connection();
  const session = await getSession();
  if (!session) {
    return (
      <SignInNeeded title="Entre para ver suas apostas">
        As apostas ficam guardadas na sua conta, com o resultado de cada seleção.
      </SignInNeeded>
    );
  }
  const now = new Date();
  await settleDue(prisma, now, { userId: session.user.id });

  const f = {
    status: pickParam(search.situacao, BET_STATUS_FILTERS, "abertas"),
    kind: pickParam(search.tipo, BET_KIND_FILTERS, "todos"),
    period: pickParam(search.periodo, PERIOD_FILTERS, "30d"),
    limit: pickLimit(search.limite),
  };
  const params: Record<string, string> = {};
  if (f.status !== "abertas") params.situacao = f.status;
  if (f.kind !== "todos") params.tipo = f.kind;
  if (f.period !== "30d") params.periodo = f.period;
  const { bets, hasMore } = await listBets(session.user.id, f, now);
  const common = { params, basePath: "/apostas" };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <FilterChips
          {...common}
          label="Situação"
          param="situacao"
          options={STATUS_OPTIONS}
          current={f.status}
          defaultValue="abertas"
        />
        <FilterChips
          {...common}
          label="Tipo de aposta"
          param="tipo"
          options={KIND_OPTIONS}
          current={f.kind}
          defaultValue="todos"
        />
        <FilterChips
          {...common}
          label="Período"
          param="periodo"
          options={PERIOD_OPTIONS}
          current={f.period}
          defaultValue="30d"
        />
      </div>

      {bets.length ? (
        <>
          <ul className="grid gap-3 lg:grid-cols-2" aria-label="Apostas">
            {bets.map((b) => (
              <BetCard key={b.id} bet={b} now={now} />
            ))}
          </ul>
          {hasMore ? (
            <Button asChild variant="outline" className="self-center">
              <Link
                href={`/apostas?${new URLSearchParams({ ...params, limite: String(f.limit + 20) })}`}
                scroll={false}
              >
                Mostrar mais
              </Link>
            </Button>
          ) : null}
        </>
      ) : (
        <EmptyState
          title={f.status === "abertas" ? "Nenhuma aposta em aberto" : "Nenhuma aposta aqui"}
          action={
            <Button asChild variant="outline">
              <Link href="/esportes">Ver os jogos</Link>
            </Button>
          }
        >
          {f.status === "abertas"
            ? "Escolha uma odd para montar o bilhete. As apostas resolvidas ficam em “Resolvidas”."
            : "Nenhuma aposta com esses filtros. Tente outro período ou tipo."}
        </EmptyState>
      )}
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-9 w-80" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
