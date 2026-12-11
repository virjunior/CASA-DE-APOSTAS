/**
 * Estado das buscas nos providers (`ProviderSync`): quando foi a última, se ainda vale (TTL) e quanto resta de cota.
 * O "claim" grava o horário ANTES de buscar, num UPDATE condicional: duas páginas abertas juntas não gastam cota
 * em dobro.
 */
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";

/** `true` se esta chamada ganhou o direito de buscar agora (não havia busca dentro do TTL). */
export async function claimSync(
  db: PrismaClient,
  provider: string,
  resource: string,
  ttlSeconds: number,
  now: Date,
): Promise<boolean> {
  const stale = new Date(now.getTime() - ttlSeconds * 1000);
  const { count } = await db.providerSync.updateMany({
    where: { provider, resource, fetchedAt: { lt: stale } },
    data: { fetchedAt: now, ttlSeconds },
  });
  if (count) return true;
  try {
    await db.providerSync.create({ data: { provider, resource, fetchedAt: now, ttlSeconds } });
    return true;
  } catch (e) {
    // Já existe e está dentro do TTL (ou outra chamada criou agora).
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
    throw e;
  }
}

export async function recordSync(
  db: PrismaClient,
  provider: string,
  resource: string,
  r: { quotaUsed?: number | null; quotaRemaining?: number | null; error?: string | null },
) {
  await db.providerSync.updateMany({
    where: { provider, resource },
    data: {
      ...(r.quotaUsed != null && { quotaUsed: r.quotaUsed }),
      ...(r.quotaRemaining !== undefined && { quotaRemaining: r.quotaRemaining }),
      lastError: r.error ?? null,
    },
  });
}

/** Menor cota restante que o provider informou (na busca mais recente); `null` se nunca informou. */
export async function quotaRemaining(db: PrismaClient, provider: string): Promise<number | null> {
  const last = await db.providerSync.findFirst({
    where: { provider, quotaRemaining: { not: null } },
    orderBy: { fetchedAt: "desc" },
    select: { quotaRemaining: true },
  });
  return last?.quotaRemaining ?? null;
}
