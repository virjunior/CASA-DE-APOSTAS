import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

/**
 * Regras de risco dos E2E (D45). Com as regras padrão, as apostas pequenas de ~50 contas de teste na primeira linha
 * somam mais de 200 créditos e mexem a odd no meio da suíte: outro teste em paralelo recebe "as odds mudaram" no
 * lugar do que esperava. Aqui só mexe acima de 400 créditos (o risk.spec aposta 450), e mexe inteiro já em 450.
 *
 * `set` grava a regra; `unset` apaga, mas só se ainda for a dos testes (não pisa numa regra editada à mão).
 */
const E2E_RULES = { moveMinHandleCents: 40_000, moveFullHandleCents: 45_000 };
const KEY = "riskRules";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL não definida");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1 }) });
try {
  if (process.argv[2] === "set") {
    const current = await prisma.setting.findUnique({ where: { key: KEY } });
    if (current && JSON.stringify(current.value) !== JSON.stringify(E2E_RULES)) {
      console.log("[teste] riskRules já tem regra própria; os E2E usam a que está lá");
    } else {
      await prisma.setting.upsert({
        where: { key: KEY },
        create: { key: KEY, value: E2E_RULES },
        update: { value: E2E_RULES },
      });
    }
  } else if (process.argv[2] === "unset") {
    const current = await prisma.setting.findUnique({ where: { key: KEY } });
    if (current && JSON.stringify(current.value) === JSON.stringify(E2E_RULES))
      await prisma.setting.delete({ where: { key: KEY } });
  } else {
    throw new Error("uso: e2e-risk-rules.mts set|unset");
  }
} finally {
  await prisma.$disconnect();
}
