import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { connection } from "next/server";
import { BarChart } from "@/components/admin/bar-chart";
import { CasinoEdgeForm, MarginForm } from "@/components/admin/admin-action";
import { formatCredits } from "@/lib/format";
import { getAdmin } from "@/server/admin/access";
import { casinoDashboard, dashboard, houseMarginBps } from "@/server/admin/queries";

const DAYS = 14;
const pct = (bps: number | null) =>
  bps === null ? "—" : `${(bps / 100).toFixed(1).replace(".", ",").replace("-", "−")}%`;
const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

/** Layout e página rodam em paralelo no Next: a página confere o acesso por conta própria. */
export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await connection();
  if (!(await getAdmin())) return null;
  const now = new Date();
  const [d, margin, casino] = await Promise.all([
    dashboard(now, DAYS),
    houseMarginBps(),
    casinoDashboard(now, DAYS),
  ]);
  const s = d.summary;
  const tiles = [
    { label: "Volume resolvido", value: formatCredits(s.handleCents), hint: `${s.count} apostas` },
    { label: "GGR", value: formatCredits(s.ggrCents), hint: "volume − pago" },
    { label: "Payout", value: pct(s.payoutBps), hint: `${formatCredits(s.paidCents)} pagos` },
    {
      label: "Margem real × teórica",
      value: `${pct(s.realMarginBps)} × ${pct(s.theoreticalMarginBps)}`,
      hint: "real = GGR / volume",
    },
    {
      label: "Em aberto",
      value: formatCredits(d.open.stakeCents),
      hint: `${d.open.count} apostas`,
    },
    { label: "Contas", value: String(d.users.total), hint: `${d.users.new} novas` },
  ];

  return (
    <main className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold uppercase sm:text-4xl">Painel</h1>
        <p className="text-fg-muted">
          Últimos {DAYS} dias, só apostas já resolvidas. Créditos fictícios.
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3" data-testid="admin-tiles">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1 rounded-md border border-line p-4">
            <dt className="text-sm text-fg-muted">{t.label}</dt>
            <dd className="tabular font-mono text-xl font-semibold sm:text-2xl">{t.value}</dd>
            <dd className="text-xs text-fg-muted">{t.hint}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-fg-muted">
        Margem teórica: a que as odds embutiam, ponderada pelo valor apostado. Com pouco volume a
        real oscila muito; ela converge para a teórica conforme o volume cresce.
      </p>

      <section className="grid gap-6 lg:grid-cols-2" aria-label="Gráficos por dia">
        <BarChart
          id="chart-handle"
          title="Volume resolvido por dia"
          points={d.series.map((p) => ({
            key: p.day,
            label: shortDay(p.day),
            valueCents: p.handleCents,
          }))}
        />
        <BarChart
          id="chart-ggr"
          title="GGR por dia (abaixo da linha: a casa pagou mais do que recebeu)"
          points={d.series.map((p) => ({
            key: p.day,
            label: shortDay(p.day),
            valueCents: p.ggrCents,
          }))}
        />
      </section>

      <section aria-labelledby="por-esporte" className="flex flex-col gap-3">
        <h2 id="por-esporte" className="font-display text-xl font-semibold uppercase">
          Por esporte
        </h2>
        {d.sports.length ? (
          <div
            className="overflow-x-auto rounded-md border border-line focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            role="region"
            aria-label="Tabela por esporte"
            tabIndex={0}
          >
            <table className="w-full min-w-xl text-sm">
              <thead>
                <tr className="border-b border-line text-left text-fg-muted">
                  <th scope="col" className="px-3 py-2 font-normal">
                    Esporte
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    Apostas
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    Volume
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    GGR
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    Margem real
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">
                    Teórica
                  </th>
                </tr>
              </thead>
              <tbody className="tabular font-mono">
                {d.sports.map((r) => (
                  <tr key={r.sport} className="border-b border-line last:border-b-0">
                    <th scope="row" className="px-3 py-2 text-left font-sans font-medium">
                      {r.sport}
                    </th>
                    <td className="px-3 py-2 text-right">{r.count}</td>
                    <td className="px-3 py-2 text-right">{formatCredits(r.handleCents)}</td>
                    <td className="px-3 py-2 text-right">{formatCredits(r.ggrCents)}</td>
                    <td className="px-3 py-2 text-right">{pct(r.realMarginBps)}</td>
                    <td className="px-3 py-2 text-right">{pct(r.theoreticalMarginBps)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-fg-muted">Nenhuma aposta resolvida no período.</p>
        )}
      </section>

      <section aria-labelledby="cassino" className="flex flex-col gap-3">
        <h2 id="cassino" className="font-display text-xl font-semibold uppercase">
          Cassino
        </h2>
        <p className="text-sm text-fg-muted">
          Rodadas encerradas nos últimos {DAYS} dias. RTP = pago ÷ apostado; GGR = apostado − pago.
          {casino.open.count
            ? ` Em jogo agora: ${casino.open.count} rodadas, ${formatCredits(casino.open.stakeCents)} apostados.`
            : ""}
        </p>
        <div
          className="overflow-x-auto rounded-md border border-line focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          role="region"
          aria-label="Tabela do cassino"
          tabIndex={0}
          data-testid="admin-casino"
        >
          <table className="w-full min-w-xl text-sm">
            <thead>
              <tr className="border-b border-line text-left text-fg-muted">
                <th scope="col" className="px-3 py-2 font-normal">
                  Jogo
                </th>
                <th scope="col" className="px-3 py-2 text-right font-normal">
                  Rodadas
                </th>
                <th scope="col" className="px-3 py-2 text-right font-normal">
                  Apostado
                </th>
                <th scope="col" className="px-3 py-2 text-right font-normal">
                  GGR
                </th>
                <th scope="col" className="px-3 py-2 text-right font-normal">
                  RTP real
                </th>
                <th scope="col" className="px-3 py-2 text-right font-normal">
                  Teórico
                </th>
              </tr>
            </thead>
            <tbody className="tabular font-mono">
              {casino.games.map((g) => (
                <tr key={g.game} className="border-b border-line">
                  <th scope="row" className="px-3 py-2 text-left font-sans font-medium">
                    {g.name}
                  </th>
                  <td className="px-3 py-2 text-right">{g.count}</td>
                  <td className="px-3 py-2 text-right">{formatCredits(g.handleCents)}</td>
                  <td className="px-3 py-2 text-right">{formatCredits(g.ggrCents)}</td>
                  <td className="px-3 py-2 text-right">{pct(g.rtpBps)}</td>
                  <td className="px-3 py-2 text-right">{pct(g.theoryBps)}</td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="px-3 py-2 text-left font-sans font-semibold">
                  Total
                </th>
                <td className="px-3 py-2 text-right">{casino.total.count}</td>
                <td className="px-3 py-2 text-right">{formatCredits(casino.total.handleCents)}</td>
                <td className="px-3 py-2 text-right">{formatCredits(casino.total.ggrCents)}</td>
                <td className="px-3 py-2 text-right">{pct(casino.total.rtpBps)}</td>
                <td className="px-3 py-2 text-right" />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="config"
        className="flex flex-col gap-3 rounded-md border border-line p-4 sm:p-5"
      >
        <h2 id="config" className="font-display text-xl font-semibold uppercase">
          Configuração
        </h2>
        <MarginForm bps={margin} />
        <CasinoEdgeForm bps={casino.edgeBps} />
      </section>
    </main>
  );
}
