import { execSync } from "node:child_process";

/**
 * Apaga as contas criadas pelos E2E e, depois delas (as apostas apontam para as seleções), os jogos do teste da
 * jornada. Os scripts rodam no tsx porque o client do Prisma é ESM.
 */
export default function globalTeardown() {
  execSync("pnpm exec tsx scripts/clean-test-users.mts", { stdio: "inherit" });
  execSync("pnpm exec tsx scripts/e2e-fixture.mts clean", { stdio: "inherit" });
  execSync("pnpm exec tsx scripts/e2e-risk-rules.mts unset", { stdio: "inherit" });
}
