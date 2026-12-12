import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
    // Só no dev: o prisma dev expõe um banco-sombra na porta seguinte. O deploy (migrate deploy) não usa.
    // Vazio conta como ausente: no deploy, `SHADOW_DATABASE_URL=` evita que o dotenv traga o banco-sombra local.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL || undefined,
  },
});
