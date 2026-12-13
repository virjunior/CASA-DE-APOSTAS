import { Suspense } from "react";
import { connection } from "next/server";
import { WithdrawalReview } from "@/components/admin/withdrawal-review";
import { Skeleton } from "@/components/ui/skeleton";
import { personLabel } from "@/lib/demo";
import { formatCredits, formatKickoff } from "@/lib/format";
import { getAdmin } from "@/server/admin/access";
import { prisma } from "@/server/db/prisma";
import { pendingWithdrawals, reconciliation } from "@/server/payments/payments";

export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await connection();
  const admin = await getAdmin();
  if (!admin) return null;
  const now = new Date();
  const [queue, recon] = await Promise.all([
    pendingWithdrawals(prisma),
    reconciliation(prisma, now),
  ]);

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold uppercase sm:text-4xl">Pagamentos</h1>
        <p className="text-fg-muted">
          Pix e saques de demonstração. O valor do saque sai do saldo no pedido; recusar devolve.
        </p>
      </header>

      <section aria-labelledby="fila" className="flex flex-col gap-3">
        <h2 id="fila" className="font-display text-xl font-semibold uppercase">
          Saques na fila ({queue.length})
        </h2>
        {queue.length ? (
          <ul className="rounded-md border border-line" data-testid="withdraw-queue">
            {queue.map((w) => {
              const who = personLabel(w.user, admin.demo);
              return (
                <li
                  key={w.id}
                  className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-b-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-medium break-words">{who}</p>
                    <p className="text-sm text-fg-muted">
                      pediu{" "}
                      <span className="tabular font-mono text-fg">
                        {formatCredits(w.amountCents)}
                      </span>{" "}
                      ·{" "}
                      <time dateTime={w.createdAt.toISOString()}>
                        {formatKickoff(w.createdAt, now)}
                      </time>{" "}
                      · saldo agora{" "}
                      <span className="tabular font-mono">
                        {formatCredits(w.user.wallet?.balanceCents ?? 0)}
                      </span>
                    </p>
                  </div>
                  <WithdrawalReview withdrawalId={w.id} who={who} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-fg-muted">Nenhum saque esperando.</p>
        )}
      </section>

      <section aria-labelledby="conciliacao" className="flex flex-col gap-3">
        <h2 id="conciliacao" className="font-display text-xl font-semibold uppercase">
          Conciliação ({recon.days} dias)
        </h2>
        <p className="text-sm text-fg-muted">
          O que as cobranças e os saques dizem contra o que o extrato diz. Diferença zero e nenhum
          item sem par: as contas fecham.
        </p>
        <div
          className="overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          role="region"
          aria-label="Conciliação"
          tabIndex={0}
        >
          <table className="w-full min-w-lg text-sm" data-testid="reconciliation">
            <thead>
              <tr className="text-left text-fg-muted">
                <th scope="col" className="px-4 py-2 font-normal">
                  Linha
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  Esperado
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  No extrato
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  Diferença
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  Sem par
                </th>
              </tr>
            </thead>
            <tbody>
              {recon.lines.map((l) => (
                <tr key={l.key} className="border-t border-line">
                  <th scope="row" className="px-4 py-2 text-left font-medium">
                    {l.label}
                  </th>
                  <td className="px-4 py-2 text-right tabular font-mono">
                    {formatCredits(l.expectedCents)}
                  </td>
                  <td className="px-4 py-2 text-right tabular font-mono">
                    {formatCredits(l.ledgerCents)}
                  </td>
                  <td
                    className={`px-4 py-2 text-right tabular font-mono ${l.diffCents ? "text-down" : ""}`}
                  >
                    {formatCredits(l.diffCents)}
                    {l.diffCents ? " ⚠" : " ✓"}
                  </td>
                  <td className="px-4 py-2 text-right tabular font-mono">{l.unmatched.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
