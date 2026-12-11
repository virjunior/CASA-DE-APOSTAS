import { defineConfig, devices } from "@playwright/test";

// E2E contra o build de produção (`next build` + `next start`), numa porta própria. O `next dev` compila sob demanda e
// chegou a levar 9 s numa resposta com 4 workers em paralelo, o que deixava os testes instáveis. Assim o `pnpm dev`
// na 3000 pode continuar aberto enquanto os testes rodam.
const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  use: { baseURL: BASE_URL, trace: "on-first-retry" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm build && pnpm start -p ${PORT}`,
    url: BASE_URL,
    // Sempre um build novo: reaproveitar um servidor antigo testaria código velho.
    reuseExistingServer: false,
    timeout: 300_000,
    // O Better Auth confere a origem das requisições contra esta URL.
    env: { BETTER_AUTH_URL: BASE_URL },
  },
});
