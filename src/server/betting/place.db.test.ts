// Integração: roda contra o Postgres do .env com o seed carregado (`pnpm db:seed`). Sem DATABASE_URL, é pulado.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("gravar aposta (banco)", () => {
  let prisma: PrismaClient;
  let place: typeof import("./place");
  let userId: string;
  let sels: { selectionId: string; oddMilli: number; eventId: string }[] = [];

  beforeAll(async () => {
    prisma = (await import("@/server/db/prisma")).prisma;
    place = await import("./place");
    const { openWallet } = await import("@/server/wallet/wallet");
    const user = await prisma.user.create({
      data: { name: "Teste Aposta", email: `aposta-${Date.now()}@teste.invalid` },
    });
    userId = user.id;
    await openWallet(prisma, userId);
    // Três jogos futuros diferentes, seleção "casa" do resultado final.
    const rows = await prisma.selection.findMany({
      where: {
        code: "HOME",
        market: {
          type: "MATCH_RESULT",
          status: "OPEN",
          event: { startsAt: { gt: new Date(Date.now() + 3_600_000) } },
        },
      },
      include: { market: true },
      take: 3,
      orderBy: { market: { event: { startsAt: "asc" } } },
    });
    sels = rows.map((r) => ({
      selectionId: r.id,
      oddMilli: r.oddMilli,
      eventId: r.market.eventId,
    }));
  });

  afterAll(async () => {
    if (userId) await prisma.user.delete({ where: { id: userId } });
  });

  const balance = async () =>
    (await prisma.wallet.findUniqueOrThrow({ where: { userId } })).balanceCents;
  const pick = (n: number) =>
    sels.slice(0, n).map(({ selectionId, oddMilli }) => ({ selectionId, oddMilli }));

  it("o seed tem jogos futuros para apostar", () => {
    expect(sels).toHaveLength(3);
  });

  it("múltipla debita a carteira, grava as pernas e o ledger", async () => {
    const before = await balance();
    const r = await place.placeBets(prisma, userId, {
      requestId: randomUUID(),
      policy: "none",
      selections: pick(2),
      mode: "multiple",
      stakeCents: 1000,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(await balance()).toBe(before - 1000);
    const bet = await prisma.bet.findUniqueOrThrow({
      where: { id: r.betIds[0]! },
      include: { legs: true },
    });
    expect(bet.kind).toBe("MULTIPLE");
    expect(bet.legs).toHaveLength(2);
    const expected = Math.floor((1000 * sels[0]!.oddMilli * sels[1]!.oddMilli) / 1_000_000);
    expect(bet.potentialReturnCents).toBe(expected);
    const entry = await prisma.ledgerEntry.findFirst({ where: { refId: bet.id } });
    expect(entry).toMatchObject({ type: "STAKE", amountCents: -1000 });
  });

  it("o mesmo envio repetido não cria outra aposta", async () => {
    const requestId = randomUUID();
    const input = {
      requestId,
      policy: "none" as const,
      selections: pick(1),
      mode: "single" as const,
      stakes: { [sels[0]!.selectionId]: 500 },
    };
    const [a, b] = await Promise.all([
      place.placeBets(prisma, userId, input),
      place.placeBets(prisma, userId, input),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect(
      await prisma.bet.count({ where: { userId, clientRequestId: { startsWith: requestId } } }),
    ).toBe(1);
  });

  it("odd diferente da vista é recusada, salvo se o apostador aceitar", async () => {
    const seen = [{ selectionId: sels[0]!.selectionId, oddMilli: sels[0]!.oddMilli - 50 }];
    const before = await balance();
    const r = await place.placeBets(prisma, userId, {
      requestId: randomUUID(),
      policy: "none",
      selections: seen,
      mode: "single",
      stakes: { [sels[0]!.selectionId]: 500 },
    });
    expect(r).toEqual({
      ok: false,
      code: "ODDS_CHANGED",
      changes: { [sels[0]!.selectionId]: sels[0]!.oddMilli },
    });
    expect(await balance()).toBe(before);

    const ok = await place.placeBets(prisma, userId, {
      requestId: randomUUID(),
      policy: "higher",
      selections: seen,
      mode: "single",
      stakes: { [sels[0]!.selectionId]: 500 },
    });
    expect(ok.ok).toBe(true);
  });

  it("sem saldo não grava nada", async () => {
    const before = await balance();
    const count = await prisma.bet.count({ where: { userId } });
    const r = await place.placeBets(prisma, userId, {
      requestId: randomUUID(),
      policy: "none",
      selections: pick(1),
      mode: "single",
      stakes: { [sels[0]!.selectionId]: before + 100 },
    });
    expect(r.ok).toBe(false);
    expect(await balance()).toBe(before);
    expect(await prisma.bet.count({ where: { userId } })).toBe(count);
  });

  it("sistema 2/3 cobra 3 linhas", async () => {
    const before = await balance();
    const r = await place.placeBets(prisma, userId, {
      requestId: randomUUID(),
      policy: "none",
      selections: pick(3),
      mode: "system",
      k: 2,
      stakePerLineCents: 200,
    });
    expect(r.ok).toBe(true);
    expect(await balance()).toBe(before - 600);
  });

  it("seleção de mercado fechado é recusada", async () => {
    await prisma.market.updateMany({
      where: { selections: { some: { id: sels[2]!.selectionId } } },
      data: { status: "SUSPENDED" },
    });
    try {
      const r = await place.placeBets(prisma, userId, {
        requestId: randomUUID(),
        policy: "none",
        selections: pick(3).slice(2),
        mode: "single",
        stakes: { [sels[2]!.selectionId]: 500 },
      });
      expect(r).toEqual({ ok: false, code: "CLOSED", selectionIds: [sels[2]!.selectionId] });
    } finally {
      await prisma.market.updateMany({
        where: { selections: { some: { id: sels[2]!.selectionId } } },
        data: { status: "OPEN" },
      });
    }
  });
});
