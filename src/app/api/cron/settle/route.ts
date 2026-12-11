import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { settleDue } from "@/server/betting/settle";

/**
 * Liquidação de todo mundo, para um agendador externo (cron da Vercel na fase 17). Exige
 * `Authorization: Bearer <CRON_SECRET>`; sem o segredo configurado, a rota fica desligada.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const sent = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const ok =
    Boolean(secret) &&
    sent.length === expected.length &&
    timingSafeEqual(Buffer.from(sent), Buffer.from(expected));
  if (!ok) return Response.json({ error: "não autorizado" }, { status: 401 });

  const report = await settleDue(prisma, new Date());
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
