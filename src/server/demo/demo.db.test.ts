// Integração: contas demo (D38) contra o Postgres do .env. Usa as contas demo de verdade e as deixa restauradas.
import "dotenv/config";
import { verifyPassword } from "better-auth/crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  DEMO_ADMIN_EMAIL,
  DEMO_PASSWORD,
  DEMO_USER_EMAIL,
  maskEmail,
  personLabel,
} from "@/lib/demo";

const hasDb = Boolean(process.env.DATABASE_URL);

describe("máscara do admin demo", () => {
  it("esconde nome e e-mail de contas reais, mas não das contas demo", () => {
    expect(maskEmail("maria.souza@gmail.com")).toBe("m•••@•••");
    expect(maskEmail(DEMO_USER_EMAIL)).toBe(DEMO_USER_EMAIL);
    expect(personLabel({ name: "Maria Souza", email: "maria@x.com" }, true)).toBe(
      "M••• (m•••@•••)",
    );
    expect(personLabel({ name: "Maria", email: "maria@x.com" }, false, " · ")).toBe(
      "Maria · maria@x.com",
    );
  });
});

describe.skipIf(!hasDb)("contas demo (banco)", () => {
  let prisma: PrismaClient;
  let ensureDemoAccounts: typeof import("./demo").ensureDemoAccounts;

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    ({ ensureDemoAccounts } = await import("./demo"));
  });

  it("cria as duas contas com senha, papel e carteira; restaura senha, limites e saldo", async () => {
    await ensureDemoAccounts(prisma);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_USER_EMAIL } });
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_ADMIN_EMAIL } });
    expect(user.role).toBe("USER");
    expect(admin.role).toBe("ADMIN");

    // Bagunça: senha trocada, papel tirado, autoexclusão, limite e saldo zerado.
    await prisma.account.updateMany({
      where: { userId: user.id, providerId: "credential" },
      data: { password: "x" },
    });
    await prisma.user.update({ where: { id: admin.id }, data: { role: "USER" } });
    await prisma.responsibleSettings.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        selfExcludedUntil: new Date(Date.now() + 86_400_000),
        lossLimitCents: 1,
      },
      update: { selfExcludedUntil: new Date(Date.now() + 86_400_000), lossLimitCents: 1 },
    });
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: user.id } });
    const { postEntry } = await import("@/server/wallet/wallet");
    await prisma.$transaction((tx) =>
      postEntry(tx, {
        walletId: wallet.id,
        type: "ADJUST",
        amountCents: 250 - wallet.balanceCents,
      }),
    );

    const r = await ensureDemoAccounts(prisma);
    expect(r.find((x) => x.email === DEMO_USER_EMAIL)).toMatchObject({
      created: false,
      toppedUpCents: 100_000 - 250,
    });

    const cred = await prisma.account.findFirstOrThrow({
      where: { userId: user.id, providerId: "credential" },
    });
    expect(await verifyPassword({ hash: cred.password!, password: DEMO_PASSWORD })).toBe(true);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })).role).toBe("ADMIN");
    const rs = await prisma.responsibleSettings.findUniqueOrThrow({ where: { userId: user.id } });
    expect(rs.selfExcludedUntil).toBeNull();
    expect(rs.lossLimitCents).toBeNull();
    expect((await prisma.wallet.findUniqueOrThrow({ where: { id: wallet.id } })).balanceCents).toBe(
      100_000,
    );
    const last = await prisma.ledgerEntry.findFirstOrThrow({
      where: { walletId: wallet.id },
      orderBy: { createdAt: "desc" },
    });
    expect(last).toMatchObject({ type: "ADJUST", refType: "DemoReset", amountCents: 99_750 });
  });
});
