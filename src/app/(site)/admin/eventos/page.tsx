import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { connection } from "next/server";
import Link from "next/link";
import { EventActions } from "@/components/admin/admin-action";
import { SearchForm } from "@/components/admin/search-form";
import { FilterChips, pickParam } from "@/components/history/filter-chips";
import { formatKickoff } from "@/lib/format";
import { getAdmin } from "@/server/admin/access";
import { listEvents } from "@/server/admin/queries";

const FILTERS = ["proximos", "ao-vivo", "encerrados"] as const;
const STATUS_LABEL = {
  SCHEDULED: "Agendado",
  LIVE: "Ao vivo",
  FINISHED: "Encerrado",
  CANCELLED: "Cancelado",
} as const;

export default function Page(props: PageProps<"/admin/eventos">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: PageProps<"/admin/eventos">) {
  await connection();
  if (!(await getAdmin())) return null;
  const sp = await searchParams;
  const filter = pickParam(sp.filtro, FILTERS, "proximos");
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const now = new Date();
  const events = await listEvents(filter, q, now);
  const params: Record<string, string> = {};
  if (filter !== "proximos") params.filtro = filter;
  if (q) params.q = q;

  return (
    <main className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-semibold uppercase sm:text-4xl">Eventos</h1>
      <div className="flex flex-col gap-3">
        <FilterChips
          basePath="/admin/eventos"
          params={params}
          label="Situação"
          param="filtro"
          options={[
            { value: "proximos", label: "Próximos" },
            { value: "ao-vivo", label: "Ao vivo" },
            { value: "encerrados", label: "Encerrados" },
          ]}
          current={filter}
          defaultValue="proximos"
        />
        <SearchForm
          action="/admin/eventos"
          q={q}
          label="Time, competição ou páreo"
          hidden={filter !== "proximos" ? { filtro: filter } : undefined}
        />
      </div>
      {events.length ? (
        <ul className="flex flex-col rounded-md border border-line" aria-label="Eventos">
          {events.map((e) => (
            <li
              key={e.id}
              className="flex flex-col gap-3 border-b border-line p-4 last:border-b-0 md:flex-row md:items-start md:justify-between"
              data-testid="admin-event"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link href={`/evento/${e.id}`} className="font-medium hover:underline">
                  {e.title}
                </Link>
                <p className="text-sm text-fg-muted">
                  {e.sport} · {e.competition} · {formatKickoff(e.startsAt, now)}
                </p>
                <p className="text-sm">
                  {STATUS_LABEL[e.status]} · {e.open} abertos
                  {e.suspended ? ` · ${e.suspended} suspensos` : ""} de {e.markets} mercados
                </p>
              </div>
              <EventActions
                eventId={e.id}
                open={e.status === "FINISHED" || e.status === "CANCELLED" ? 0 : e.open}
                suspended={e.status === "FINISHED" || e.status === "CANCELLED" ? 0 : e.suspended}
                cancellable={e.status === "SCHEDULED" || e.status === "LIVE"}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-muted">Nenhum evento com esse filtro.</p>
      )}
    </main>
  );
}
