import { defineConfig, devices } from "@playwright/test";

// E2E contra o build de produção (`next build` + `next start`), numa porta própria. O `next dev` compila sob demanda e
// chegou a levar 9 s numa resposta com 4 workers em paralelo, o que deixava os testes instáveis. Assim o `pnpm dev`
// na 3000 pode continuar aberto enquanto os testes rodam.
const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  // Fixo em 4: o padrão é metade dos núcleos, e num processador de 16 threads isso dá 8 navegadores contra um
  // servidor só. Com 8, cada render leva ~4,5 s (D29) e os testes que esperam 5 s falhavam 3–4 por rodada.
  workers: 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  use: { baseURL: BASE_URL, trace: "on-first-retry" },
  projects: [
    // Sem WebGL no desktop: quatro navegadores sem cabeça rodando o campo 3D da landing disputam a GPU e atrasam
    // as outras telas (o "Sair" passava de 5 s). O 3D é enfeite e já cai para o SVG quando não há WebGL.
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], launchOptions: { args: ["--disable-webgl"] } },
    },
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
