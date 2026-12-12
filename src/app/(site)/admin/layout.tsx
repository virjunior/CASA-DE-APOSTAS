import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { EmptyState } from "@/components/catalog/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { DEMO_ADMIN_MESSAGE } from "@/lib/demo";
import { getAdmin } from "@/server/admin/access";

export const metadata: Metadata = { title: "Admin | Crava Bet", robots: { index: false } };

/**
 * Só renderiza as páginas para quem tem papel ADMIN no banco. As actions conferem de novo: esconder a tela não é a
 * barreira.
 */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-6 pb-16 sm:px-5">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Gate>{children}</Gate>
      </Suspense>
    </div>
  );
}

async function Gate({ children }: { children: ReactNode }) {
  await connection();
  const admin = await getAdmin();
  if (!admin) {
    return (
      <main>
        <h1 className="sr-only">Área restrita</h1>
        <EmptyState
          title="Área restrita"
          action={
            <Button asChild variant="outline">
              <Link href="/esportes">Voltar para os esportes</Link>
            </Button>
          }
        >
          Esta área é só para a equipe da casa.
        </EmptyState>
      </main>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-fg-muted">
          Admin · <span className="text-fg">{admin.name}</span>
        </p>
        <AdminNav />
        {admin.demo ? (
          <p className="rounded-md border border-line px-4 py-3 text-sm" data-testid="admin-demo">
            {DEMO_ADMIN_MESSAGE} Nomes e e-mails das contas aparecem mascarados.
          </p>
        ) : null}
      </div>
      {children}
    </>
  );
}
