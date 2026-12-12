import "dotenv/config";
import { prisma } from "../src/server/db/prisma";
import { ensureDemoAccounts } from "../src/server/demo/demo";

/** `pnpm db:demo`: cria ou restaura as contas demo (D38), o mesmo que o cron diário faz. */
try {
  for (const r of await ensureDemoAccounts(prisma)) {
    console.log(
      `[demo] ${r.email}: ${r.created ? "criada" : "restaurada"}${r.toppedUpCents ? `, saldo +${r.toppedUpCents / 100}` : ""}`,
    );
  }
} finally {
  await prisma.$disconnect();
}
