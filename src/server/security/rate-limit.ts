import "server-only";
import { headers } from "next/headers";
import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Limite de requisições das server actions e do SSE. Fica na mesma tabela do Better Auth
 * (`RateLimit`), com prefixo próprio na chave para não colidir com as dele (IP + caminho).
 * Janela fixa: conta a partir do 1º pedido e zera quando a janela vence. Um único UPSERT,
 * então dois pedidos ao mesmo tempo não escapam do limite.
 */
export type Rule = { windowSec: number; max: number };

export const RULES = {
  bet: { windowSec: 60, max: 30 },
  cashOut: { windowSec: 60, max: 20 },
  exotic: { windowSec: 60, max: 60 },
  casino: { windowSec: 60, max: 60 },
  casinoSeed: { windowSec: 60, max: 10 },
  // Espera do crash: uma por rodada curta, ~3 por minuto numa longa (cada uma dura até 20 s).
  crashWait: { windowSec: 60, max: 90 },
  favorite: { windowSec: 60, max: 60 },
  wallet: { windowSec: 60, max: 10 },
  limits: { windowSec: 60, max: 10 },
  admin: { windowSec: 60, max: 60 },
  // Webhook do Pix fictício, por IP: a assinatura já barra o resto; isto só evita martelar o banco.
  pixWebhook: { windowSec: 60, max: 60 },
  // Por IP: no dev o E2E abre dezenas de páginas do mesmo localhost.
  live: { windowSec: 60, max: process.env.NODE_ENV === "production" ? 30 : 600 },
} satisfies Record<string, Rule>;

/** `true` se o pedido cabe no limite (e já o conta). */
export async function hit(db: PrismaClient, key: string, rule: Rule, now = Date.now()) {
  const windowMs = BigInt(rule.windowSec * 1000);
  const at = BigInt(now);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("id", "key", "count", "lastRequest")
    VALUES (gen_random_uuid()::text, ${`app:${key}`}, 1, ${at})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN ${at} - "RateLimit"."lastRequest" >= ${windowMs} THEN 1
                     ELSE "RateLimit"."count" + 1 END,
      "lastRequest" = CASE WHEN ${at} - "RateLimit"."lastRequest" >= ${windowMs} THEN ${at}
                           ELSE "RateLimit"."lastRequest" END
    RETURNING "count"`;
  return (rows[0]?.count ?? 0) <= rule.max;
}

/** IP do cliente: o 1º do `x-forwarded-for` (a Vercel o preenche e sobrescreve o que vier de fora). */
export function ipFrom(h: Headers): string {
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export async function requestIp(): Promise<string> {
  return ipFrom(await headers());
}
