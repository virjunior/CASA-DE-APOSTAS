import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import Link from "next/link";
import { connection } from "next/server";
import { formatCredits, formatKickoff, formatOdd } from "@/lib/format";
import { personLabel } from "@/lib/demo";
import { getAdmin } from "@/server/admin/access";
import { risk, riskBook, riskProfiles } from "@/server/admin/queries";
import { TIER_LABEL } from "@/server/domain/risk/limits";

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
  const [r, books, profiles] = await Promise.all([risk(now), riskBook(now), riskProfiles(now)]);
  const rules = profiles.rules;

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold uppercase sm:text-4xl">Risco</h1>
        <p className="text-fg-muted">
          {r.openBets} apostas em aberto · pagamento máximo possível{" "}
          <span className="tabular font-mono text-fg">{formatCredits(r.totalLiabilityCents)}</span>
        </p>
      </header>

      <section aria-labelledby="livro" className="flex flex-col gap-3">
        <h2 id="livro" className="font-display text-xl font-semibold uppercase">
          Resultado da casa por desfecho
        </h2>
        <p className="text-sm text-fg-muted">
          Para cada resultado possível, quanto a casa ganha ou perde se ele sair, com as apostas
          simples abertas do mercado. A odd de quem recebe dinheiro demais cai sozinha (no máximo{" "}
          {pctBps(rules.moveCapBps)}) e a dos outros sobe, sem a margem diminuir. Piores mercados
          primeiro.
        </p>
        {books.length ? (
          <ul className="flex flex-col gap-4" data-testid="risk-book">
            {books.map((b) => (
              <li key={b.marketId} className="rounded-md border border-line">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-2">
                  <span>
                    <Link href={`/evento/${b.eventId}`} className="font-medium hover:underline">
                      {b.event}
                    </Link>
                    <span className="text-fg-muted"> · {b.market}</span>
                  </span>
                  <span className="text-sm text-fg-muted">
                    apostado{" "}
                    <span className="tabular font-mono text-fg">
                      {formatCredits(b.handleCents)}
                    </span>
                  </span>
                </div>
                <div
                  className="overflow-x-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  role="region"
                  aria-label={`Livro de ${b.event}`}
                  tabIndex={0}
                >
                  <table className="w-full min-w-xl text-sm">
                    <thead>
                      <tr className="text-left text-fg-muted">
                        <th scope="col" className="px-4 py-2 font-normal">
                          Se sair
                        </th>
                        <th scope="col" className="px-4 py-2 text-right font-normal">
                          Odd agora
                        </th>
                        <th scope="col" className="px-4 py-2 text-right font-normal">
                          Apostado
                        </th>
                        <th scope="col" className="px-4 py-2 text-right font-normal">
                          Casa paga
                        </th>
                        <th scope="col" className="px-4 py-2 text-right font-normal">
                          Resultado da casa
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {b.outcomes.map((o) => (
                        <tr key={o.selectionId} className="border-t border-line">
                          <th scope="row" className="px-4 py-2 text-left font-medium">
                            {o.label}
                          </th>
                          <td className="px-4 py-2 text-right tabular font-mono">
                            {formatOdd(o.oddMilli)}
                            <Shift bps={o.shiftBps} />
                          </td>
                          <td className="px-4 py-2 text-right tabular font-mono">
                            {formatCredits(o.handleCents)}
                          </td>
                          <td className="px-4 py-2 text-right tabular font-mono">
                            {formatCredits(o.payoutCents)}
                          </td>
                          <td
                            className={`px-4 py-2 text-right tabular font-mono font-semibold ${o.netCents < 0 ? "text-down" : "text-up"}`}
                          >
                            {o.netCents > 0 ? "+" : ""}
                            {formatCredits(o.netCents)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted">Nenhuma aposta simples aberta nos mercados de resultado.</p>
        )}
      </section>

      <section aria-labelledby="perfis" className="flex flex-col gap-3" data-testid="risk-profiles">
        <h2 id="perfis" className="font-display text-xl font-semibold uppercase">
          Limites por perfil
        </h2>
        <p className="text-sm text-fg-muted">
          Cada apostador pode pôr até {formatCredits(rules.maxStakePerMarketCents)} por mercado. Com{" "}
          {rules.profileMinBets} apostas ou mais em {rules.profileWindowDays} dias, quem lucra{" "}
          {pctBps(rules.watchRoiBps)} do apostado fica “{TIER_LABEL.WATCH}” (
          {pctBps(rules.watchFactorBps)} do limite) e quem lucra {pctBps(rules.sharpRoiBps)} fica “
          {TIER_LABEL.SHARP}” ({pctBps(rules.sharpFactorBps)}). A casa paga no máximo{" "}
          {formatCredits(rules.maxLiabilityPerSelectionCents)} por seleção nas simples, e a aposta
          ao vivo espera {rules.liveDelaySeconds} s antes de ser aceita.
        </p>
        {profiles.flagged.length ? (
          <ol className="flex flex-col rounded-md border border-line">
            {profiles.flagged.map((f) => (
              <li
                key={f.userId}
                className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 border-b border-line px-4 py-2 last:border-b-0"
              >
                <span className="min-w-0 truncate">
                  {f.user ? personLabel(f.user, admin.demo, " · ") : f.userId}
                </span>
                <span className="text-sm text-fg-muted">
                  {TIER_LABEL[f.profile.tier]} · lucro {pctBps(f.profile.roiBps)} em {f.bets}{" "}
                  apostas · limite{" "}
                  <span className="tabular font-mono text-fg">{formatCredits(f.limitCents)}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-fg-muted">Ninguém com limite reduzido no período.</p>
        )}
      </section>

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

const pctBps = (bps: number) =>
  `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Deslocamento da odd pelo dinheiro: seta e sinal, além da cor. */
function Shift({ bps }: { bps: number }) {
  if (!bps) return null;
  const down = bps < 0;
  return (
    <span className={`ml-2 text-xs ${down ? "text-down" : "text-up"}`}>
      <span aria-hidden>{down ? "▼" : "▲"}</span>
      <span className="sr-only">{down ? "caiu" : "subiu"}</span> {pctBps(Math.abs(bps))}
    </span>
  );
}
