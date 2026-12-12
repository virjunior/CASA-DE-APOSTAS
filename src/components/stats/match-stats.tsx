import { cn } from "cn";
import { formatDayLabel } from "@/lib/format";
import type { FormView, MatchStatsView } from "@/server/catalog/stats";

const FORM_NAME = { V: "vitória", E: "empate", D: "derrota" } as const;

/** Últimos resultados como letras: a cor reforça, mas quem informa é a letra (e o rótulo de cada jogo). */
function FormRow({ team, form }: { team: string; form: FormView }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="font-medium">{team}</p>
      {form.length ? (
        <ol
          className="flex gap-1"
          aria-label={`Últimos jogos de ${team}, do mais recente ao mais antigo`}
        >
          {form.map((f, i) => (
            <li
              key={i}
              title={f.label}
              className={cn(
                "grid size-7 place-items-center rounded-sm border font-mono text-xs font-semibold",
                f.result === "V" && "border-primary bg-primary text-primary-foreground",
                f.result === "E" && "border-line-strong",
                f.result === "D" && "border-line-strong text-fg-muted",
              )}
            >
              <span aria-hidden="true">{f.result}</span>
              <span className="sr-only">
                {FORM_NAME[f.result]}: {f.label}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-fg-muted">Ainda não jogou nesta competição.</p>
      )}
    </div>
  );
}

export function MatchStats({
  stats,
  home,
  away,
  now,
}: {
  stats: MatchStatsView;
  home: string;
  away: string;
  now: Date;
}) {
  const { h2h } = stats;
  const total = h2h.homeWins + h2h.draws + h2h.awayWins;
  return (
    <section aria-labelledby="estatisticas" className="flex flex-col gap-4">
      <h2 id="estatisticas" className="font-display text-xl font-semibold uppercase">
        Estatísticas
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-3 rounded-md border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold text-fg-muted uppercase">Forma (últimos 5)</h3>
          <FormRow team={home} form={stats.homeForm} />
          <FormRow team={away} form={stats.awayForm} />
        </div>

        <div className="flex flex-col gap-3 rounded-md border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold text-fg-muted uppercase">Confronto direto</h3>
          {total ? (
            <>
              <dl className="grid grid-cols-3 text-center tabular">
                {[
                  [home, h2h.homeWins],
                  ["Empates", h2h.draws],
                  [away, h2h.awayWins],
                ].map(([label, n]) => (
                  <div key={label} className="flex flex-col-reverse gap-1">
                    <dt className="truncate text-xs text-fg-muted">{label}</dt>
                    <dd className="font-mono text-2xl font-semibold">{n}</dd>
                  </div>
                ))}
              </dl>
              <ul className="flex flex-col gap-1 text-sm">
                {h2h.matches.map((m, i) => (
                  <li key={i} className="flex justify-between gap-3 border-t border-line pt-1">
                    <span>
                      {m.homeName}{" "}
                      <span className="tabular font-mono font-semibold">
                        {m.home}–{m.away}
                      </span>{" "}
                      {m.awayName}
                    </span>
                    <time dateTime={m.startsAt.toISOString()} className="shrink-0 text-fg-muted">
                      {formatDayLabel(m.startsAt, now)}
                    </time>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-fg-muted">
              Os dois ainda não se enfrentaram nesta competição.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
