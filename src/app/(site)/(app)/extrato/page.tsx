import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { cn } from "cn";
import { EmptyState } from "@/components/catalog/empty-state";
import { PageHeading } from "@/components/catalog/page-heading";
import { AccountTabs } from "@/components/history/account-tabs";
import { FilterChips, pickLimit, pickParam } from "@/components/history/filter-chips";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DepositDemo } from "@/components/wallet/deposit-demo";
import type { LedgerType } from "@/generated/prisma/client";
import { formatCredits, formatKickoff } from "@/lib/format";
import { getSession } from "@/server/auth/session";
import { LEDGER_FILTERS, listLedger, PERIOD_FILTERS } from "@/server/betting/history";
import { settleDue } from "@/server/betting/settle";
import { prisma } from "@/server/db/prisma";
import { DEPOSIT_OPTIONS_CENTS } from "@/server/responsible/responsible";
import { getBalanceCents } from "@/server/wallet/wallet";

export const metadata: Metadata = { title: "Extrato | Crava Bet" };

const TYPE_LABEL: Record<LedgerType, string> = {
  DEPOSIT_DEMO: "Créditos de boas-vindas",
  STAKE: "Aposta",
  PAYOUT: "Prêmio",
  CASHOUT: "Cash out",
  REFUND: "Devolução",
  ADJUST: "Ajuste",
  DEPOSIT_PIX: "Pix recebido",
  WITHDRAWAL: "Saque pedido",
  WITHDRAWAL_REVERSAL: "Saque recusado (devolvido)",
};

function entryLabel(type: LedgerType, refType: string | null) {
  if (refType === "DemoDeposit") return "Créditos adicionados";
  if (refType === "CasinoRound") return `${TYPE_LABEL[type]} no cassino`;
  return TYPE_LABEL[type];
}

const TYPE_OPTIONS = [
  { value: "tudo", label: "Tudo" },
  { value: "apostas", label: "Apostas" },
  { value: "premios", label: "Prêmios e devoluções" },
  { value: "bonus", label: "Créditos" },
  { value: "pix", label: "Pix e saques" },
];
const PERIOD_OPTIONS = [
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "tudo", label: "Tudo" },
];

export default function Page({ searchParams }: PageProps<"/extrato">) {
  return (
    <main className="flex flex-col gap-6">
      <PageHeading title="Extrato">Créditos fictícios: nada aqui vale dinheiro.</PageHeading>
      <AccountTabs active="extrato" />
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        {searchParams.then((sp) => (
          <LedgerContent search={sp} />
        ))}
      </Suspense>
    </main>
  );
}

async function LedgerContent({
  search,
}: {
  search: Record<string, string | string[] | undefined>;
}) {
  await connection();
  const session = await getSession();
  if (!session) {
    return (
      <SignInNeeded title="Entre para ver o extrato">
        Cada aposta, prêmio e devolução aparece aqui, com o saldo depois de cada um.
      </SignInNeeded>
    );
  }
  const now = new Date();
  await settleDue(prisma, now, { userId: session.user.id });
  const f = {
    type: pickParam(search.tipo, LEDGER_FILTERS, "tudo"),
    period: pickParam(search.periodo, PERIOD_FILTERS, "30d"),
    limit: pickLimit(search.limite),
  };
  const params: Record<string, string> = {};
  if (f.type !== "tudo") params.tipo = f.type;
  if (f.period !== "30d") params.periodo = f.period;
  const [{ entries, hasMore }, balance] = await Promise.all([
    listLedger(session.user.id, f, now),
    getBalanceCents(prisma, session.user.id),
  ]);
  const common = { params, basePath: "/extrato" };

  return (
    <div className="flex flex-col gap-5">
      <p className="flex items-baseline gap-2">
        <span className="text-fg-muted">Saldo agora</span>
        <span className="tabular font-mono text-2xl font-semibold">{formatCredits(balance)}</span>
        <span className="text-sm text-fg-muted">créditos</span>
      </p>
      <DepositDemo options={DEPOSIT_OPTIONS_CENTS} />
      <div className="flex flex-col gap-2">
        <FilterChips
          {...common}
          label="Tipo de lançamento"
          param="tipo"
          options={TYPE_OPTIONS}
          current={f.type}
          defaultValue="tudo"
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

      {entries.length ? (
        <>
          <ul className="rounded-md border border-line" aria-label="Lançamentos">
            {entries.map((e) => {
              const credit = e.amountCents > 0;
              return (
                <li
                  key={e.id}
                  className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
                  data-testid="ledger-entry"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{entryLabel(e.type, e.refType)}</p>
                    <p className="text-xs text-fg-muted">
                      <time dateTime={e.createdAt.toISOString()}>
                        {formatKickoff(e.createdAt, now)}
                      </time>
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={cn("tabular font-mono font-semibold", credit && "text-up")}
                      data-testid="ledger-amount"
                    >
                      {credit ? "+" : "−"} {formatCredits(Math.abs(e.amountCents))}
                      <span className="sr-only">{credit ? " entrou" : " saiu"}</span>
                    </p>
                    <p className="tabular font-mono text-xs text-fg-muted">
                      <span className="sr-only">saldo depois: </span>
                      {formatCredits(e.balanceAfterCents)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          {hasMore ? (
            <Button asChild variant="outline" className="self-center">
              <Link
                href={`/extrato?${new URLSearchParams({ ...params, limite: String(f.limit + 20) })}`}
                scroll={false}
              >
                Mostrar mais
              </Link>
            </Button>
          ) : null}
        </>
      ) : (
        <EmptyState title="Nenhum lançamento">
          Nenhum lançamento com esses filtros. Tente outro período.
        </EmptyState>
      )}
    </div>
  );
}
