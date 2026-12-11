import { Suspense } from "react";
import { SportsNav, SportsNavSkeleton } from "@/components/catalog/sports-nav";
import { TabBar } from "@/components/site/main-nav";

/** Área de apostas: esportes à esquerda (computador), conteúdo no meio, barra de abas embaixo (celular). */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 px-4 pt-6 pb-24 sm:px-5 md:pb-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <div className="sticky top-22">
          <Suspense fallback={<SportsNavSkeleton />}>
            <SportsNav />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col gap-8">{children}</div>
      <TabBar />
    </div>
  );
}
