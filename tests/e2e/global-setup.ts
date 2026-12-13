import { execSync } from "node:child_process";

/**
 * Cria/restaura as contas demo (D38) uma vez antes de tudo. Num `beforeAll` rodaria uma vez por worker, e quatro
 * scripts criando o mesmo usuário ao mesmo tempo esbarram no e-mail único.
 */
export default function globalSetup() {
  execSync("pnpm exec tsx scripts/demo.mts", { stdio: "inherit" });
  execSync("pnpm exec tsx scripts/e2e-risk-rules.mts set", { stdio: "inherit" });
}
