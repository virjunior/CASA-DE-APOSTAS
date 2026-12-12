import { Suspense } from "react";
import { SlipPanelMount, SlipSheetMount } from "@/components/bet/slip-mount";
import { SportsNav, SportsNavSkeleton } from "@/components/catalog/sports-nav";
import { TabBar } from "@/components/site/main-nav";
import { ExclusionGate } from "@/components/site/exclusion-gate";
import { ProviderRefresh } from "@/components/site/provider-refresh";

/**
 * Área de apostas: esportes à esquerda (computador), conteúdo no meio, bilhete à direita (tela larga) ou numa folha
 * de baixo (celular e tablet), barra de abas embaixo (celular).
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-6 px-4 pt-6 pb-40 sm:px-5 md:pb-24 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_20rem] xl:pb-10">
      <aside className="hidden lg:block">
        <div className="sticky top-22">
          <Suspense fallback={<SportsNavSkeleton />}>
            <SportsNav />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col gap-8">{children}</div>
      <aside className="hidden xl:block" aria-label="Bilhete de apostas">
        <Suspense fallback={null}>
          <SlipPanelMount />
        </Suspense>
      </aside>
      <div className="xl:hidden">
        <Suspense fallback={null}>
          <SlipSheetMount />
        </Suspense>
      </div>
      <TabBar />
      <Suspense fallback={null}>
        <ProviderRefresh />
      </Suspense>
      <Suspense fallback={null}>
        <ExclusionGate />
      </Suspense>
    </div>
  );
}
