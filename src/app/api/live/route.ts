import type { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { eventStatusAt, type LiveStatus } from "@/server/domain/events/status";
import { currentMarketOdds, liveViewFor, type LiveView } from "@/server/live/live";
import { hit, ipFrom, RULES } from "@/server/security/rate-limit";

export type LiveEventPayload = {
  status: LiveStatus;
  live: LiveView | null;
  markets: Record<string, { open: boolean; odds: Record<string, number> }>;
};
export type LivePayload = Record<string, LiveEventPayload>;

const TICK_MS = 2000;
/** Recarrega do banco (mercado liquidado, status) de tempos em tempos; o resto é conta. */
const RELOAD_MS = 20_000;
/** Fecha a conexão antes do limite de duração da função; o EventSource reconecta sozinho. */
const LIFETIME_MS = 55_000;

/**
 * SSE do ao vivo: GET /api/live?ids=a,b. Cada mensagem traz o estado completo dos eventos pedidos (não só o que
 * mudou), então uma reconexão não perde nada.
 */
export async function GET(req: NextRequest) {
  // Cada conexão vive 55 s e recarrega do banco a cada 20 s: sem limite, um script abre centenas.
  // O navegador reconecta ~1×/min por aba, então 30 conexões novas por minuto sobram para uso real.
  if (!(await hit(prisma, `live:${ipFrom(req.headers)}`, RULES.live))) {
    return new Response("Muitas conexões. Tente de novo em um minuto.", {
      status: 429,
      headers: { "Retry-After": "60" },
    });
  }
  const ids = (req.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .filter((s) => /^[\w-]{1,64}$/.test(s))
    .slice(0, 50);

  const load = () =>
    prisma.event.findMany({
      where: { id: { in: ids } },
      include: {
        competition: { select: { sport: { select: { slug: true } } } },
        participants: { select: { role: true, participant: { select: { rating: true } } } },
        markets: {
          include: {
            selections: { select: { id: true, code: true, oddMilli: true, shiftBps: true } },
          },
        },
      },
    });
  type Rows = Awaited<ReturnType<typeof load>>;

  const snapshot = (rows: Rows, now: Date): LivePayload =>
    Object.fromEntries(
      rows.map((e) => [
        e.id,
        {
          status: eventStatusAt(
            { startsAt: e.startsAt, status: e.status, sportSlug: e.competition.sport.slug },
            now,
          ),
          live: liveViewFor(e, now),
          markets: Object.fromEntries(e.markets.map((m) => [m.id, currentMarketOdds(e, m, now)])),
        },
      ]),
    );

  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const began = Date.now();
      let rows: Rows = ids.length ? await load() : [];
      let loadedAt = Date.now();
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        clearInterval(timer);
        controller.close();
      };
      const send = () => {
        const now = new Date();
        controller.enqueue(
          encoder.encode(`id: ${now.getTime()}\ndata: ${JSON.stringify(snapshot(rows, now))}\n\n`),
        );
      };
      controller.enqueue(encoder.encode("retry: 2000\n\n"));
      send();
      timer = setInterval(() => {
        void (async () => {
          if (closed) return;
          if (Date.now() - began > LIFETIME_MS) return close();
          if (Date.now() - loadedAt > RELOAD_MS) {
            rows = await load();
            loadedAt = Date.now();
          }
          if (!closed) send();
        })().catch(close);
      }, TICK_MS);
      req.signal.addEventListener("abort", close);
    },
    cancel() {
      clearInterval(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
