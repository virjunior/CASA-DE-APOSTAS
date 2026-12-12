import "dotenv/config";
import { prisma } from "../src/server/db/prisma";
import { rollCatalog } from "../src/server/seed/roll-db";

/** `pnpm db:roll`: o mesmo catálogo rolante do cron diário, para o banco local não envelhecer (D35). */
try {
  const r = await rollCatalog(prisma, new Date());
  console.log(
    `[catálogo] ${r.created} eventos novos; limpeza: ${r.deleted.markets} mercados e ${r.deleted.races} páreos antigos`,
  );
} finally {
  await prisma.$disconnect();
}
