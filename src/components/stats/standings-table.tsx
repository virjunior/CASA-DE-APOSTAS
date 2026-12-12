import type { TableView } from "@/server/catalog/stats";

const cell = "px-2 py-2 text-right";

/** Classificação da liga. Colunas abreviadas com o nome completo no `abbr` (leitor de tela lê o título). */
export function StandingsTable({ table, caption }: { table: TableView; caption: string }) {
  const cols: { key: keyof TableView["rows"][number]; short: string; full: string }[] = [
    { key: "points", short: "P", full: "Pontos" },
    { key: "played", short: "J", full: "Jogos" },
    { key: "won", short: "V", full: "Vitórias" },
    ...(table.hasDraws ? [{ key: "drawn" as const, short: "E", full: "Empates" }] : []),
    { key: "lost", short: "D", full: "Derrotas" },
    { key: "scoredFor", short: "GP", full: "Pró" },
    { key: "scoredAgainst", short: "GC", full: "Contra" },
  ];
  return (
    <div
      className="relative overflow-x-auto rounded-md border border-line focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      role="region"
      aria-label={caption}
      tabIndex={0}
    >
      <table className="w-full min-w-md text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-fg-muted">
            <th scope="col" className="w-10 px-2 py-2 text-right font-normal">
              <abbr title="Posição" className="no-underline">
                #
              </abbr>
            </th>
            <th scope="col" className="px-2 py-2 text-left font-normal">
              Time
            </th>
            {cols.map((c) => (
              <th key={c.key} scope="col" className={`${cell} font-normal`}>
                <abbr title={c.full} className="no-underline">
                  {c.short}
                </abbr>
              </th>
            ))}
            <th scope="col" className={`${cell} font-normal`}>
              <abbr title="Saldo" className="no-underline">
                SG
              </abbr>
            </th>
          </tr>
        </thead>
        <tbody className="tabular font-mono">
          {table.rows.map((r) => {
            const diff = r.scoredFor - r.scoredAgainst;
            return (
              <tr key={r.teamId} className="border-b border-line last:border-b-0">
                <td className={`${cell} text-fg-muted`}>{r.position}</td>
                <th scope="row" className="px-2 py-2 text-left font-sans font-medium">
                  {r.name}
                </th>
                {cols.map((c) => (
                  <td key={c.key} className={c.key === "points" ? `${cell} font-semibold` : cell}>
                    {r[c.key]}
                  </td>
                ))}
                <td className={cell}>{diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : "0"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
