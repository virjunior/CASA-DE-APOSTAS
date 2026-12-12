import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Telas não importam o sorteio do cassino: ele usa node:crypto e o Next embutiria ~450 KB de polyfill.
    files: ["src/components/**", "src/hooks/**", "src/lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/server/domain/casino/fair", "@/server/domain/casino/draws"],
              message: "Usa node:crypto: só o servidor importa (ver draws.ts).",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/generated/**",
    // Relatório gerado pelo `pnpm test:coverage` e o cluster do Postgres local.
    "coverage/**",
    ".pgdata/**",
  ]),
]);

export default eslintConfig;
