import type { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER } from "@/server/domain/payments/payments";
import { handlePixWebhook } from "@/server/payments/payments";
import { hit, ipFrom, RULES } from "@/server/security/rate-limit";

/** Aviso grande não é aviso de Pix: corta antes de ler. */
const MAX_BODY = 4_096;

/**
 * Webhook do Pix FICTÍCIO (fase 19, D46). Pública como seria a de verdade, mas só aceita aviso assinado com o
 * segredo do site (HMAC-SHA256 de `timestamp.corpo`, até 5 min de idade). Repetido: 200 sem creditar de novo.
 */
export async function POST(req: NextRequest) {
  if (!(await hit(prisma, `pixhook:${ipFrom(req.headers)}`, RULES.pixWebhook)))
    return Response.json({ ok: false, error: "RATE" }, { status: 429 });
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return Response.json({ ok: false, error: "SIZE" }, { status: 413 });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return Response.json({ ok: false, error: "SIZE" }, { status: 413 });
  const r = await handlePixWebhook(
    prisma,
    raw,
    req.headers.get(SIGNATURE_HEADER),
    req.headers.get(TIMESTAMP_HEADER),
    new Date(),
  );
  return Response.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
}
