import type { NextRequest } from "next/server";
import { builderQuote } from "@/server/betting/builder";
import { prisma } from "@/server/db/prisma";

/** Cotação do "criar aposta": GET /api/builder?ids=a,b,c. */
export async function GET(req: NextRequest) {
  const ids = (req.nextUrl.searchParams.get("ids") ?? "")
    .split(",")
    .filter((s) => /^[\w-]{1,64}$/.test(s))
    .slice(0, 7);
  const quote = await builderQuote(prisma, ids);
  return Response.json(quote, { headers: { "Cache-Control": "no-store" } });
}
