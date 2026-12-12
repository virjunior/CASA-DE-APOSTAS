// Integração: roda contra o Postgres do .env. Sem DATABASE_URL, é pulado.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("rate limit (banco)", () => {
  let prisma: PrismaClient;
  let rl: typeof import("./rate-limit");
  const key = `teste:${randomUUID()}`;
  const rule = { windowSec: 60, max: 3 };

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    rl = await import("./rate-limit");
  });

  afterAll(async () => {
    await prisma.rateLimit.deleteMany({ where: { key: `app:${key}` } });
  });

  it("deixa passar até o máximo e barra o seguinte", async () => {
    const t = 1_000_000;
    const got = [];
    for (let i = 0; i < 4; i++) got.push(await rl.hit(prisma, key, rule, t + i));
    expect(got).toEqual([true, true, true, false]);
  });

  it("zera quando a janela vence", async () => {
    expect(await rl.hit(prisma, key, rule, 1_000_000 + 60_000)).toBe(true);
  });

  it("pedidos simultâneos não passam do limite", async () => {
    const k = `${key}:par`;
    const got = await Promise.all(
      Array.from({ length: 6 }, () => rl.hit(prisma, k, rule, 5_000_000)),
    );
    expect(got.filter(Boolean)).toHaveLength(3);
    await prisma.rateLimit.deleteMany({ where: { key: `app:${k}` } });
  });

  it("IP: 1º do x-forwarded-for", () => {
    expect(rl.ipFrom(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(rl.ipFrom(new Headers())).toBe("local");
  });
});
