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
  // Fase 18: o deslocamento das odds fica gravado na seleção. Mercado sem aposta simples aberta volta ao zero,
  // senão a odd continuaria mexida pelo dinheiro de contas que não existem mais.
  const reset = await prisma.selection.updateMany({
    where: {
      shiftBps: { not: 0 },
      market: {
        selections: { none: { legs: { some: { bet: { status: "OPEN", kind: "SINGLE" } } } } },
      },
    },
    data: { shiftBps: 0 },
  });
  if (reset.count) console.log(`[teste] ${reset.count} odds deslocadas voltaram ao modelo`);
} finally {
  await prisma.$disconnect();
}
