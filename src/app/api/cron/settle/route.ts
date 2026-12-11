import type { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { settleDue } from "@/server/betting/settle";
import { cronAuthorized } from "@/server/cron/auth";

/** Liquidação de todo mundo, para o cron da Vercel. */
export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return Response.json({ error: "não autorizado" }, { status: 401 });
  const report = await settleDue(prisma, new Date());
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
