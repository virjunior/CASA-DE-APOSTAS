import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cron/auth";
import { prisma } from "@/server/db/prisma";
import { syncProviders } from "@/server/providers/sync";
import { settleDue } from "@/server/betting/settle";
import { rollCatalog } from "@/server/seed/roll-db";

/**
 * Busca jogos/odds/resultados reais (respeitando TTL e cota), liquida o que ficou resolvido e rola o catálogo
 * fictício (próximos 7 dias; limpa o que passou de 14 dias sem aposta). Liquida antes de apagar.
 */
export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "não autorizado" }, { status: 401 });
  const now = new Date();
  const sync = await syncProviders(prisma, now);
  const settle = await settleDue(prisma, now);
  const roll = await rollCatalog(prisma, now);
  return Response.json({ sync, settle, roll }, { headers: { "Cache-Control": "no-store" } });
}
