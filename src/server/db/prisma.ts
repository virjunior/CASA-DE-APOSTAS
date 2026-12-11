import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL não definida (veja .env.example)");

/**
 * Tamanho do pool. O Postgres local do `prisma dev` (PGlite, D09) fecha conexões quando várias chegam juntas
 * ("Server has closed the connection" com os E2E em paralelo); com 1 conexão as consultas fazem fila e passam.
 * No Neon (deploy) vale o padrão do pg, 10. DATABASE_POOL_MAX manda em qualquer caso.
 */
const isPrismaDev = /localhost:5121[45]/.test(connectionString);
const max = Number(process.env.DATABASE_POOL_MAX) || (isPrismaDev ? 1 : 10);

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ adapter: new PrismaPg({ connectionString, max }) });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
