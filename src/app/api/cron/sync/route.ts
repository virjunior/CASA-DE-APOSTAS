import type { NextRequest } from "next/server";
import { cronAuthorized } from "@/server/cron/auth";
import { prisma } from "@/server/db/prisma";
import { syncProviders } from "@/server/providers/sync";
import { settleDue } from "@/server/betting/settle";

/** Busca jogos/odds/resultados reais (respeitando TTL e cota) e liquida o que ficou resolvido. */
export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "não autorizado" }, { status: 401 });
  const now = new Date();
  const sync = await syncProviders(prisma, now);
  const settle = await settleDue(prisma, now);
  return Response.json({ sync, settle }, { headers: { "Cache-Control": "no-store" } });
}
