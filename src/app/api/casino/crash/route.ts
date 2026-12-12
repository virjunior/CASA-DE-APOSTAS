import type { NextRequest } from "next/server";
import { getSession } from "@/server/auth/session";
import { crashWaitMs, stepCrash } from "@/server/casino/crash";
import { prisma } from "@/server/db/prisma";
import { hit, RULES } from "@/server/security/rate-limit";

/** Espera no máximo isto por pedido; a tela pede de novo se a rodada ainda voa. */
const MAX_WAIT_MS = 20_000;

/**
 * Espera do crash (D37): GET /api/casino/crash?round=ID responde quando a rodada acaba (queda ou saque automático)
 * ou depois de 20 s. É rota, não server action: o Next roda as actions de uma tela em fila, e uma espera longa
 * seguraria o clique de "sacar".
 */
export async function GET(req: NextRequest) {
  const roundId = req.nextUrl.searchParams.get("round") ?? "";
  if (!/^[\w-]{1,64}$/.test(roundId)) return new Response("Rodada inválida.", { status: 400 });
  const session = await getSession();
  if (!session) return new Response("Entre na sua conta.", { status: 401 });
  const userId = session.user.id;
  if (!(await hit(prisma, `crash-wait:${userId}`, RULES.crashWait)))
    return new Response("Muitos pedidos.", { status: 429, headers: { "Retry-After": "60" } });

  const wait = await crashWaitMs(prisma, userId, roundId, new Date(), MAX_WAIT_MS);
  // Abortado pela tela (saque manual, troca de página): não segura a função à toa.
  if (wait > 0)
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, wait + 5);
      req.signal.addEventListener("abort", () => {
        clearTimeout(t);
        resolve();
      });
    });
  if (req.signal.aborted) return new Response(null, { status: 499 });
  const r = await stepCrash(prisma, userId, { roundId, cashout: false }, new Date());
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}
