import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { connection } from "next/server";
import { formatCredits, formatKickoff, formatOdd } from "@/lib/format";
import { personLabel } from "@/lib/demo";
import { getAdmin } from "@/server/admin/access";
import { risk } from "@/server/admin/queries";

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
  const r = await risk(now);

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold uppercase sm:text-4xl">Risco</h1>
        <p className="text-fg-muted">
          {r.openBets} apostas em aberto · pagamento máximo possível{" "}
          <span className="tabular font-mono text-fg">{formatCredits(r.totalLiabilityCents)}</span>
        </p>
      </header>

      <section aria-labelledby="exposicao" className="flex flex-col gap-3">
        <h2 id="exposicao" className="font-display text-xl font-semibold uppercase">
          Maior exposição por seleção
        </h2>
        <p className="text-sm text-fg-muted">
          Quanto sai se a seleção ganhar, somando todas as apostas abertas que dependem dela (já sem
          a parte encerrada por cash out). Numa múltipla, o valor conta em cada seleção dela.
        </p>
        {r.exposure.length ? (
          <div
            className="overflow-x-auto rounded-md border border-line focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            role="region"
            aria-label="Tabela de exposição"
            tabIndex={0}
          >
            <table className="w-full min-w-2xl text-sm" data-testid="exposure-table">
              <thead>
                <tr className="border-b border-line text-left text-fg-muted">
                  <th scope="col" className="px-3 py-2 font-normal">
                    Seleção
                  </th>
                  <th scope="col" className="px-3 py-2 font-normal">
                    Evento
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    Odd
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    Apostas
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    Pagamento possível
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.exposure.map((e) => (
                  <tr key={e.selectionId} className="border-b border-line last:border-b-0">
                    <th scope="row" className="px-3 py-2 text-left font-medium">
                      {e.label}
                      <span className="block text-xs font-normal text-fg-muted">{e.market}</span>
                    </th>
                    <td className="px-3 py-2">
                      <Link href={`/evento/${e.eventId}`} className="hover:underline">
                        {e.event}
                      </Link>
                      <span className="block text-xs text-fg-muted">
                        {formatKickoff(e.startsAt, now)}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right tabular font-mono">
                      {formatOdd(e.oddMilli)}
                    </td>
                    <td className="px-3 py-2 text-right tabular font-mono">{e.bets}</td>
                    <td className="px-3 py-2 text-right tabular font-mono">
                      {formatCredits(e.liabilityCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-fg-muted">Nenhuma aposta em aberto.</p>
        )}
      </section>

      <section aria-labelledby="ganhadores" className="flex flex-col gap-3">
        <h2 id="ganhadores" className="font-display text-xl font-semibold uppercase">
          Quem mais ganhou (30 dias)
        </h2>
        {r.winners.length ? (
          <ol className="flex flex-col rounded-md border border-line">
            {r.winners.map((w) => (
              <li
                key={w.userId}
                className="flex justify-between gap-3 border-b border-line px-4 py-2 last:border-b-0"
              >
                <span className="min-w-0 truncate">
                  {w.user ? personLabel(w.user, admin.demo, " · ") : w.userId}
                </span>
                <span className="tabular font-mono">+{formatCredits(w.netCents)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-fg-muted">Ninguém no positivo no período.</p>
        )}
      </section>

      <section aria-labelledby="providers" className="flex flex-col gap-3">
        <h2 id="providers" className="font-display text-xl font-semibold uppercase">
          Providers
        </h2>
        {r.syncs.length ? (
          <ul className="flex flex-col rounded-md border border-line text-sm">
            {r.syncs.map((s) => (
              <li
                key={s.id}
                className="flex flex-col gap-0.5 border-b border-line px-4 py-2 last:border-b-0"
              >
                <span className="font-medium">
                  {s.provider} · {s.resource}
                </span>
                <span className="text-fg-muted">
                  Última busca {formatKickoff(s.fetchedAt, now)} · cota restante{" "}
                  {s.quotaRemaining ?? "sem informação"}
                  {s.lastError ? ` · erro: ${s.lastError}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted">
            Nenhum provider configurado: o catálogo vem do seed. Com as chaves no .env, a cota
            aparece aqui.
          </p>
        )}
      </section>
    </main>
  );
}
