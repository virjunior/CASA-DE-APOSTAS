import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeading } from "@/components/catalog/page-heading";
import { AccountTabs } from "@/components/history/account-tabs";
import { SignInNeeded } from "@/components/history/sign-in-needed";
import { Skeleton } from "@/components/ui/skeleton";
import { PixDeposit, SimulatePayButton } from "@/components/wallet/pix-deposit";
import { WithdrawForm } from "@/components/wallet/withdraw-form";
import { formatCredits, formatKickoff } from "@/lib/format";
import { getSession } from "@/server/auth/session";
import { prisma } from "@/server/db/prisma";
import {
  chargeStatusAt,
  PIX_OPTIONS_CENTS,
  WITHDRAW_MAX_CENTS,
  WITHDRAW_MIN_CENTS,
} from "@/server/domain/payments/payments";
import { walletActivity } from "@/server/payments/payments";
import { getBalanceCents } from "@/server/wallet/wallet";

export const metadata: Metadata = { title: "Carteira | Crava Bet" };

const CHARGE_LABEL = { PENDING: "Esperando pagamento", PAID: "Pago", EXPIRED: "Venceu" } as const;
const WITHDRAWAL_LABEL = {
  PENDING: "Na fila",
  APPROVED: "Aprovado",
  REJECTED: "Recusado",
} as const;

/**
 * Fora da área de apostas, como o Jogo responsável: quem está em autoexclusão não aposta, mas ainda pode sacar.
 */
export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pt-6 pb-16 sm:px-5">
      <PageHeading title="Carteira">
        Depósito por Pix e saque, ambos de demonstração: só créditos fictícios, nenhum banco
        envolvido.
      </PageHeading>
      <AccountTabs active="carteira" />
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  await connection();
  const session = await getSession();
  if (!session) {
    return (
      <SignInNeeded title="Entre para ver sua carteira">
        Depósito por Pix (fictício) e pedido de saque, com o histórico de cada um.
      </SignInNeeded>
    );
  }
  const now = new Date();
  const [balance, activity] = await Promise.all([
    getBalanceCents(prisma, session.user.id),
    walletActivity(prisma, session.user.id),
  ]);

  return (
    <>
      <p className="flex items-baseline gap-2">
        <span className="text-fg-muted">Saldo agora</span>
        <span className="tabular font-mono text-2xl font-semibold" data-testid="wallet-balance">
          {formatCredits(balance)}
        </span>
        <span className="text-sm text-fg-muted">créditos</span>
      </p>
      <PixDeposit options={PIX_OPTIONS_CENTS} />
      <WithdrawForm minCents={WITHDRAW_MIN_CENTS} maxCents={WITHDRAW_MAX_CENTS} />

      <section aria-labelledby="pix-history" className="flex flex-col gap-3">
        <h2 id="pix-history" className="font-display text-xl font-semibold uppercase">
          Seus Pix
        </h2>
        {activity.charges.length ? (
          <ul className="rounded-md border border-line" data-testid="pix-history">
            {activity.charges.map((c) => {
              const st = chargeStatusAt(c, now);
              return (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      <span className="tabular font-mono">{formatCredits(c.amountCents)}</span> ·{" "}
                      {CHARGE_LABEL[st]}
                    </p>
                    <p className="text-xs text-fg-muted">
                      <time dateTime={c.createdAt.toISOString()}>
                        {formatKickoff(c.createdAt, now)}
                      </time>{" "}
                      · txid <span className="font-mono">{c.txid}</span>
                    </p>
                  </div>
                  {st === "PENDING" ? <SimulatePayButton chargeId={c.id} /> : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">Nenhum Pix ainda.</p>
        )}
      </section>

      <section aria-labelledby="withdraw-history" className="flex flex-col gap-3">
        <h2 id="withdraw-history" className="font-display text-xl font-semibold uppercase">
          Seus saques
        </h2>
        {activity.withdrawals.length ? (
          <ul className="rounded-md border border-line" data-testid="withdraw-history">
            {activity.withdrawals.map((w) => (
              <li
                key={w.id}
                className="flex flex-col gap-0.5 border-b border-line px-4 py-3 last:border-b-0"
              >
                <p className="font-medium">
                  <span className="tabular font-mono">{formatCredits(w.amountCents)}</span> ·{" "}
                  {WITHDRAWAL_LABEL[w.status]}
                </p>
                <p className="text-xs text-fg-muted">
                  <time dateTime={w.createdAt.toISOString()}>
                    {formatKickoff(w.createdAt, now)}
                  </time>
                  {w.reason ? ` · Motivo: ${w.reason}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">Nenhum saque ainda.</p>
        )}
      </section>
    </>
  );
}
