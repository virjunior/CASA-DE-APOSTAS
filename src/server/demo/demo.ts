/**
 * Contas de demonstração (D38): login público para quem visita o portfólio.
 *
 * - `demo@crava.example` joga normalmente; senha, e-mail, sessões, limites e autoexclusão ficam travados (uma pessoa
 *   não pode trancar a conta para as outras).
 * - `admin@crava.example` vê o painel inteiro, mas só lê: as ações do admin recusam, e os e-mails das contas aparecem
 *   mascarados.
 * - O cron diário (e `pnpm db:demo`) cria as contas se faltarem e as devolve ao estado inicial: senha, papel, limites
 *   zerados e saldo de volta a 1.000 créditos se tiver caído abaixo disso.
 *
 * Constantes e máscara de e-mail em `@/lib/demo` (as telas também usam).
 */
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { DEMO_ADMIN_EMAIL, DEMO_PASSWORD, DEMO_USER_EMAIL } from "@/lib/demo";
import { openWallet, postEntry, WELCOME_BONUS_CENTS } from "@/server/wallet/wallet";

const ACCOUNTS = [
  { email: DEMO_USER_EMAIL, name: "Conta demo", role: "USER" },
  { email: DEMO_ADMIN_EMAIL, name: "Admin demo", role: "ADMIN" },
] as const;

export type DemoReset = { email: string; created: boolean; toppedUpCents: number }[];

/** Cria ou restaura as contas demo. Idempotente: pode rodar a cada cron. */
export async function ensureDemoAccounts(db: PrismaClient): Promise<DemoReset> {
  const out: DemoReset = [];
  for (const a of ACCOUNTS) {
    const existing = await db.user.findUnique({ where: { email: a.email }, select: { id: true } });
    const user = existing
      ? await db.user.update({ where: { id: existing.id }, data: { role: a.role, name: a.name } })
      : await db.user.create({
          data: { email: a.email, name: a.name, role: a.role, emailVerified: true },
        });

    const cred = await db.account.findFirst({
      where: { userId: user.id, providerId: "credential" },
      select: { id: true, password: true },
    });
    // Hash estragado lança erro em vez de devolver false: conta como senha errada e regrava.
    const passwordOk =
      !!cred?.password &&
      (await verifyPassword({ hash: cred.password, password: DEMO_PASSWORD }).catch(() => false));
    if (!cred) {
      await db.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: await hashPassword(DEMO_PASSWORD),
        },
      });
    } else if (!passwordOk) {
      await db.account.update({
        where: { id: cred.id },
        data: { password: await hashPassword(DEMO_PASSWORD) },
      });
    }

    await db.responsibleSettings.updateMany({
      where: { userId: user.id },
      data: {
        depositLimitCents: null,
        lossLimitCents: null,
        stakeLimitCents: null,
        sessionLimitMin: null,
        selfExcludedUntil: null,
        pendingLimits: Prisma.DbNull,
        pendingFrom: null,
      },
    });

    const wallet = await openWallet(db, user.id);
    const missing = WELCOME_BONUS_CENTS - wallet.balanceCents;
    if (missing > 0) {
      await db.$transaction((tx) =>
        postEntry(tx, {
          walletId: wallet.id,
          type: "ADJUST",
          amountCents: missing,
          refType: "DemoReset",
        }),
      );
    }
    out.push({ email: a.email, created: !existing, toppedUpCents: Math.max(0, missing) });
  }
  return out;
}
