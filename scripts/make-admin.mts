import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

/** Dá (ou tira, com --remove) o papel de admin de uma conta existente: `pnpm db:admin pessoa@exemplo.com`. */
const email = process.argv[2];
const remove = process.argv.includes("--remove");
if (!email) throw new Error("uso: pnpm db:admin <email> [--remove]");
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL não definida");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1 }) });
try {
  const { count } = await prisma.user.updateMany({
    where: { email: email.toLowerCase() },
    data: { role: remove ? "USER" : "ADMIN" },
  });
  if (!count) throw new Error(`nenhuma conta com o e-mail ${email}`);
  console.log(`[admin] ${email}: ${remove ? "papel removido" : "agora é admin"}`);
} finally {
  await prisma.$disconnect();
}
