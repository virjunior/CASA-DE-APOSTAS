import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // server-only lança erro fora do React Server; no teste ele não tem o que proteger.
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // `pnpm test:coverage` grava coverage/lcov.info, que o Coverage Gutters do VS Code pinta no código.
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "html", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/generated/**", "src/**/*.test.ts"],
    },
    projects: [
      { test: { name: "unit", include: ["src/**/*.test.ts"], exclude: ["src/**/*.db.test.ts"] } },
      {
        // Testes de banco um arquivo por vez: o Postgres local (PGlite, D09) devolve resultado vazio com várias
        // conexões ao mesmo tempo.
        test: { name: "db", include: ["src/**/*.db.test.ts"], fileParallelism: false },
      },
    ],
  },
});
