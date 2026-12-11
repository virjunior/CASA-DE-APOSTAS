import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

/**
 * Apaga as contas criadas pelos testes (e-mail `@teste.invalid`). Sem isso as apostas delas ficam no banco, e o seed
 * se recusa a rodar enquanto houver aposta. Carteira, ledger, apostas e favoritos saem em cascata.
 */
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL não definida");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1 }) });
try {
  const { count } = await prisma.user.deleteMany({
    where: { email: { endsWith: "@teste.invalid" } },
  });
  console.log(`[teste] ${count} contas de teste apagadas`);
} finally {
  await prisma.$disconnect();
}
