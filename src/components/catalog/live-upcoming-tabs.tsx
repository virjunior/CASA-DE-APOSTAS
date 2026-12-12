"use client";

import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const trigger =
  "h-10 flex-none rounded-none px-1 text-base data-active:text-fg group-data-[variant=line]/tabs-list:data-active:after:bg-acid-ink after:h-0.5";

/**
 * Duas abas no topo da lista. Abre em "Próximos" (a lista completa); "Ao vivo" mostra quantos estão rolando.
 * As duas listas vêm prontas do servidor: trocar de aba não busca nada.
 */
export function LiveUpcomingTabs({
  live,
  upcoming,
  liveCount,
  upcomingLabel = "Próximos",
}: {
  live: ReactNode;
  upcoming: ReactNode;
  liveCount: number;
  upcomingLabel?: string;
}) {
  return (
    <Tabs defaultValue="proximos" className="gap-4">
      <TabsList
        variant="line"
        className="h-11 w-full justify-start gap-6 border-b border-line"
        aria-label="Lista de jogos"
      >
        <TabsTrigger value="proximos" className={trigger}>
          {upcomingLabel}
        </TabsTrigger>
        <TabsTrigger value="ao-vivo" className={trigger}>
          Ao vivo
          <span className="rounded-xs bg-down/15 px-1.5 tabular text-xs font-semibold text-fg">
            {liveCount}
          </span>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="proximos" className="text-base">
        {upcoming}
      </TabsContent>
      <TabsContent value="ao-vivo" className="text-base">
        {live}
      </TabsContent>
    </Tabs>
  );
}
