import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { connection } from "next/server";
import { AdjustCredits } from "@/components/admin/admin-action";
import { SearchForm } from "@/components/admin/search-form";
import { Badge } from "@/components/ui/badge";
import { isDemoEmail, maskEmail, maskName } from "@/lib/demo";
import { formatCredits, formatKickoff } from "@/lib/format";
import { getAdmin } from "@/server/admin/access";
import { listUsers } from "@/server/admin/queries";

export default function Page(props: PageProps<"/admin/usuarios">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: PageProps<"/admin/usuarios">) {
  await connection();
  const admin = await getAdmin();
  if (!admin) return null;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const now = new Date();
  const users = await listUsers(q, now, !admin.demo);
  // Admin demo (D38): sem nome nem e-mail de quem se cadastrou de verdade.
  const show = (u: { name: string; email: string }) =>
    admin.demo && !isDemoEmail(u.email) ? { name: maskName(u.name), email: maskEmail(u.email) } : u;

  return (
    <main className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-semibold uppercase sm:text-4xl">Usuários</h1>
      <SearchForm action="/admin/usuarios" q={q} label={admin.demo ? "Nome" : "Nome ou e-mail"} />
      {users.length ? (
        <ul className="flex flex-col rounded-md border border-line" aria-label="Usuários">
          {users.map((u) => (
            <li
              key={u.id}
              className="flex flex-col gap-3 border-b border-line p-4 last:border-b-0 md:flex-row md:items-start md:justify-between"
              data-testid="admin-user"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {show(u).name}
                  {u.role === "ADMIN" ? <Badge variant="outline">Admin</Badge> : null}
                  {u.excluded ? <Badge variant="outline">Autoexcluído</Badge> : null}
                </p>
                <p data-testid="admin-user-email" className="truncate text-sm text-fg-muted">
                  {show(u).email}
                </p>
                <p className="tabular font-mono text-sm">
                  Saldo {formatCredits(u.balanceCents)} · {u._count.bets} apostas · 30 dias{" "}
                  {u.net30Cents > 0 ? "+" : ""}
                  {formatCredits(u.net30Cents)}
                </p>
                <p className="text-xs text-fg-muted">
                  Conta criada {formatKickoff(u.createdAt, now)}
                </p>
              </div>
              <AdjustCredits userId={u.id} name={u.name} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-muted">Ninguém com essa busca.</p>
      )}
    </main>
  );
}
