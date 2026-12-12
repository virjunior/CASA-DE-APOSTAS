import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL não definida (veja .env.example)");

/**
 * Tamanho do pool: 10, o padrão do pg, no Postgres local (D33) e no Neon. DATABASE_POOL_MAX manda em qualquer caso.
 * (Até a D33 o banco local era o `prisma dev`, que só atende uma conexão por vez e exigia pool de 1.)
 */
const max = Number(process.env.DATABASE_POOL_MAX) || 10;

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString, max }) });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
