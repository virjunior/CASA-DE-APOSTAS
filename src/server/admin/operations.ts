/**
 * Operações do admin. Cada uma muda o dado e grava o AuditLog na mesma transação: ou as duas coisas acontecem, ou
 * nenhuma. Quem chama já conferiu que `actorId` é admin.
 */
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { formatCredits } from "@/lib/format";
import { settleDue } from "@/server/betting/settle";
import { CASINO_EDGE_DEFAULT_BPS, CASINO_EDGE_KEY, casinoEdgeBps } from "@/server/casino/casino";
import { notify } from "@/server/notifications/notifications";
import { InsufficientFundsError, postEntry } from "@/server/wallet/wallet";
import { audit } from "./access";

const TX = { maxWait: 15_000, timeout: 15_000 };

export type OpResult = { ok: true; message: string } | { ok: false; message: string };

/** Suspende (ou reabre) todos os mercados ainda vivos do evento. */
export async function setEventMarkets(
  db: PrismaClient,
  actorId: string,
  eventId: string,
  status: "SUSPENDED" | "OPEN",
): Promise<OpResult> {
  return db.$transaction(async (tx) => {
    const ev = await tx.event.findUnique({ where: { id: eventId }, select: { status: true } });
    if (!ev) return { ok: false, message: "Evento não encontrado." };
    if (ev.status === "CANCELLED" || ev.status === "FINISHED")
      return { ok: false, message: "Evento já encerrado." };
    const from = status === "SUSPENDED" ? "OPEN" : "SUSPENDED";
    const { count } = await tx.market.updateMany({
      where: { eventId, status: from },
      data: { status },
    });
    if (!count) return { ok: false, message: "Nenhum mercado para mudar." };
    await audit(
      tx,
      actorId,
      status === "SUSPENDED" ? "event.suspend" : "event.reopen",
      "Event",
      eventId,
      { marketStatus: from, markets: count },
      { marketStatus: status, markets: count },
    );
    return {
      ok: true,
      message: `${count} ${count === 1 ? "mercado" : "mercados"} ${status === "SUSPENDED" ? "suspensos" : "reabertos"}.`,
    };
  }, TX);
}

/** Cancela o evento: tudo pendente vira anulado e as apostas são devolvidas na liquidação logo em seguida. */
export async function cancelEvent(
  db: PrismaClient,
  actorId: string,
  eventId: string,
  reason: string,
  now: Date,
): Promise<OpResult> {
  const r = await db.$transaction(async (tx): Promise<OpResult> => {
    const ev = await tx.event.findUnique({ where: { id: eventId }, select: { status: true } });
    if (!ev) return { ok: false, message: "Evento não encontrado." };
    if (ev.status === "CANCELLED") return { ok: false, message: "Evento já cancelado." };
    const done = await tx.event.updateMany({
      where: { id: eventId, status: { not: "CANCELLED" } },
      data: { status: "CANCELLED" },
    });
    if (!done.count) return { ok: false, message: "Evento já cancelado." };
    const selections = await tx.selection.updateMany({
      where: { market: { eventId }, result: "PENDING" },
      data: { result: "VOID" },
    });
    await tx.market.updateMany({
      where: { eventId, status: { in: ["OPEN", "SUSPENDED"] } },
      data: { status: "VOID" },
    });
    await audit(
      tx,
      actorId,
      "event.cancel",
      "Event",
      eventId,
      { status: ev.status },
      {
        status: "CANCELLED",
        voidedSelections: selections.count,
        reason,
      },
    );
    return { ok: true, message: "Evento cancelado. As apostas foram devolvidas." };
  }, TX);
  if (r.ok) await settleDue(db, now);
  return r;
}

/** Crédito ou débito manual (fictício), com motivo. Débito não deixa o saldo negativo. */
export async function adjustCredits(
  db: PrismaClient,
  actorId: string,
  userId: string,
  amountCents: number,
  reason: string,
): Promise<OpResult> {
  try {
    return await db.$transaction(async (tx) => {
      const wallet = await tx.wallet.findUnique({ where: { userId } });
      if (!wallet) return { ok: false, message: "Usuário sem carteira." } as const;
      const entry = await postEntry(tx, {
        walletId: wallet.id,
        type: "ADJUST",
        amountCents,
        refType: "AdminAdjust",
      });
      await audit(
        tx,
        actorId,
        "wallet.adjust",
        "User",
        userId,
        { balanceCents: wallet.balanceCents },
        { balanceCents: entry.balanceAfterCents, amountCents, reason },
      );
      await notify(tx, userId, {
        type: "SYSTEM",
        title: amountCents > 0 ? "Créditos adicionados pela equipe" : "Ajuste de créditos",
        body: `${amountCents > 0 ? "+" : "−"} ${formatCredits(Math.abs(amountCents))} créditos. Motivo: ${reason}`,
        href: "/extrato",
      });
      return {
        ok: true,
        message: `Saldo agora: ${formatCredits(entry.balanceAfterCents)}.`,
      } as const;
    }, TX);
  } catch (e) {
    if (e instanceof InsufficientFundsError)
      return { ok: false, message: "O débito deixaria o saldo negativo." };
    throw e;
  }
}

export const MARGIN_RANGE_BPS = { min: 200, max: 1500 } as const;

/** Margem padrão para mercados novos (os que vêm dos providers). Os já publicados ficam como estão. */
export async function setHouseMargin(
  db: PrismaClient,
  actorId: string,
  bps: number,
): Promise<OpResult> {
  return db.$transaction(async (tx) => {
    const cur = await tx.setting.findUnique({ where: { key: "houseMarginBps" } });
    const before = typeof cur?.value === "number" ? cur.value : 600;
    if (before === bps) return { ok: false, message: "A margem já é essa." } as const;
    await tx.setting.upsert({
      where: { key: "houseMarginBps" },
      create: { key: "houseMarginBps", value: bps },
      update: { value: bps },
    });
    await audit(
      tx,
      actorId,
      "setting.margin",
      "Setting",
      "houseMarginBps",
      { bps: before },
      { bps },
    );
    return { ok: true, message: "Margem salva." } as const;
  }, TX);
}

/** Margem do crash e do mines (D37). Vale para rodadas novas; a de cada rodada fica gravada nela. */
export async function setCasinoEdge(
  db: PrismaClient,
  actorId: string,
  bps: number,
): Promise<OpResult> {
  return db.$transaction(async (tx) => {
    const before = await casinoEdgeBps(tx);
    if (before === bps) return { ok: false, message: "A margem do cassino já é essa." } as const;
    await tx.setting.upsert({
      where: { key: CASINO_EDGE_KEY },
      create: { key: CASINO_EDGE_KEY, value: bps },
      update: { value: bps },
    });
    await audit(
      tx,
      actorId,
      "setting.casinoEdge",
      "Setting",
      CASINO_EDGE_KEY,
      { bps: before ?? CASINO_EDGE_DEFAULT_BPS },
      { bps },
    );
    return { ok: true, message: "Margem do cassino salva." } as const;
  }, TX);
}
