import { execSync } from "node:child_process";

/** Apaga as contas criadas pelos E2E. O script roda no tsx porque o client do Prisma é ESM. */
export default function globalTeardown() {
  execSync("pnpm exec tsx scripts/clean-test-users.mts", { stdio: "inherit" });
}
