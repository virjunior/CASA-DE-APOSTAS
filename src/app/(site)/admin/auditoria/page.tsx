import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { connection } from "next/server";
import { formatKickoff } from "@/lib/format";
import { personLabel } from "@/lib/demo";
import { getAdmin } from "@/server/admin/access";
import { listAudit } from "@/server/admin/queries";

const ACTION_LABEL: Record<string, string> = {
  "event.suspend": "Suspendeu mercados",
  "event.reopen": "Reabriu mercados",
  "event.cancel": "Cancelou evento",
  "wallet.adjust": "Ajustou créditos",
  "setting.margin": "Mudou a margem padrão",
  "withdrawal.approve": "Aprovou saque",
  "withdrawal.reject": "Recusou saque",
};

const json = (v: unknown) => (v === null || v === undefined ? "—" : JSON.stringify(v));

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
  const logs = await listAudit();

  return (
    <main className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-3xl font-semibold uppercase sm:text-4xl">Auditoria</h1>
        <p className="text-fg-muted">
          Toda ação do admin, com o antes e o depois. Não dá para apagar por aqui.
        </p>
      </header>
      {logs.length ? (
        <ul
          className="flex flex-col rounded-md border border-line"
          aria-label="Registros de auditoria"
        >
          {logs.map((l) => (
            <li
              key={l.id}
              className="flex flex-col gap-1 border-b border-line p-4 last:border-b-0"
              data-testid="audit-row"
            >
              <p className="font-medium">
                {ACTION_LABEL[l.action] ?? l.action}{" "}
                <span className="font-normal text-fg-muted">
                  · {l.entity}
                  {l.entityId ? ` ${l.entityId}` : ""}
                </span>
              </p>
              <p className="text-sm text-fg-muted">
                {l.actor ? personLabel(l.actor, admin.demo) : "conta apagada"} ·{" "}
                <time dateTime={l.createdAt.toISOString()}>{formatKickoff(l.createdAt, now)}</time>
              </p>
              <dl className="grid gap-1 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-fg-muted">Antes</dt>
                  <dd className="font-mono break-all">{json(l.before)}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-fg-muted">Depois</dt>
                  <dd className="font-mono break-all">{json(l.after)}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-muted">Nenhuma ação registrada ainda.</p>
      )}
    </main>
  );
}
