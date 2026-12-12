// Integração: operações do admin geram AuditLog, contra o Postgres do .env. Cria o próprio evento para não mexer no
// catálogo do dev.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("operações do admin (banco)", () => {
  let prisma: PrismaClient;
  let ops: typeof import("./operations");
  let adminId: string;
  let userId: string;
  let eventId: string;
  let selectionId: string;
  let marginBefore: unknown;

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    ops = await import("./operations");
    const { openWallet } = await import("@/server/wallet/wallet");
    const stamp = Date.now();
    const admin = await prisma.user.create({
      data: { name: "Admin Teste", email: `admin-${stamp}@teste.invalid`, role: "ADMIN" },
    });
    const user = await prisma.user.create({
      data: { name: "Cliente Teste", email: `cliente-${stamp}@teste.invalid` },
    });
    adminId = admin.id;
    userId = user.id;
    await openWallet(prisma, userId);
    const competition = await prisma.competition.findFirstOrThrow({
      where: { sport: { slug: "futebol" } },
    });
    const ev = await prisma.event.create({
      data: {
        competitionId: competition.id,
        name: "Evento de teste do admin",
        startsAt: new Date(Date.now() + 5 * 86_400_000),
        simSeed: 1,
        markets: {
          create: [
            {
              type: "MATCH_RESULT",
              marginBps: 600,
              selections: {
                create: [{ code: "HOME", label: "Casa", oddMilli: 2000, probability: 0.47 }],
              },
            },
            { type: "BTTS", marginBps: 600 },
          ],
        },
      },
      include: { markets: { include: { selections: true } } },
    });
    eventId = ev.id;
    selectionId = ev.markets.find((m) => m.type === "MATCH_RESULT")!.selections[0]!.id;
    marginBefore = (await prisma.setting.findUnique({ where: { key: "houseMarginBps" } }))?.value;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [userId, adminId].filter(Boolean) } } });
    if (eventId) await prisma.event.delete({ where: { id: eventId } });
    if (typeof marginBefore === "number")
      await prisma.setting.update({
        where: { key: "houseMarginBps" },
        data: { value: marginBefore },
      });
  });

  const auditCount = (action: string) =>
    prisma.auditLog.count({ where: { actorId: adminId, action } });

  it("ajuste de créditos: entra no ledger, avisa e audita; débito não deixa negativo", async () => {
    const ok = await ops.adjustCredits(prisma, adminId, userId, 5_000, "bônus de teste");
    expect(ok.ok).toBe(true);
    const w = await prisma.wallet.findUniqueOrThrow({ where: { userId } });
    expect(w.balanceCents).toBe(105_000);
    expect(await auditCount("wallet.adjust")).toBe(1);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { actorId: adminId } });
    expect(log).toMatchObject({ entity: "User", entityId: userId });
    expect(log.after).toMatchObject({ amountCents: 5_000, balanceCents: 105_000 });

    const neg = await ops.adjustCredits(prisma, adminId, userId, -999_999, "teste");
    expect(neg).toEqual({ ok: false, message: "O débito deixaria o saldo negativo." });
    expect(await auditCount("wallet.adjust")).toBe(1);
  });

  it("suspender e reabrir os mercados auditam", async () => {
    expect((await ops.setEventMarkets(prisma, adminId, eventId, "SUSPENDED")).ok).toBe(true);
    expect(await prisma.market.count({ where: { eventId, status: "SUSPENDED" } })).toBe(2);
    expect((await ops.setEventMarkets(prisma, adminId, eventId, "OPEN")).ok).toBe(true);
    expect(await auditCount("event.suspend")).toBe(1);
    expect(await auditCount("event.reopen")).toBe(1);
  });

  it("cancelar devolve as apostas e audita", async () => {
    const { placeBets } = await import("@/server/betting/place");
    const placed = await placeBets(prisma, userId, {
      requestId: randomUUID(),
      policy: "any",
      selections: [{ selectionId, oddMilli: 2000 }],
      mode: "single",
      stakes: { [selectionId]: 2_000 },
    });
    expect(placed.ok).toBe(true);
    const r = await ops.cancelEvent(prisma, adminId, eventId, "jogo adiado", new Date());
    expect(r.ok).toBe(true);
    const bet = await prisma.bet.findFirstOrThrow({ where: { userId } });
    expect(bet).toMatchObject({ status: "VOID", returnCents: 2_000 });
    expect((await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents).toBe(
      105_000,
    );
    expect(await auditCount("event.cancel")).toBe(1);
    expect((await ops.cancelEvent(prisma, adminId, eventId, "de novo", new Date())).ok).toBe(false);
  });

  it("margem padrão audita o antes e o depois", async () => {
    const target = marginBefore === 700 ? 800 : 700;
    expect((await ops.setHouseMargin(prisma, adminId, target)).ok).toBe(true);
    const log = await prisma.auditLog.findFirstOrThrow({
      where: { actorId: adminId, action: "setting.margin" },
    });
    expect(log.after).toEqual({ bps: target });
  });
});
