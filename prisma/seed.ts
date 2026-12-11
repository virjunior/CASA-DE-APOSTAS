import "dotenv/config";
import { prisma } from "../src/server/db/prisma";

async function main() {
  // Margem da casa em pontos-base: 600 = 6%.
  await prisma.setting.upsert({
    where: { key: "houseMarginBps" },
    update: {},
    create: { key: "houseMarginBps", value: 600 },
  });
  console.log("seed ok: houseMarginBps = 600");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
