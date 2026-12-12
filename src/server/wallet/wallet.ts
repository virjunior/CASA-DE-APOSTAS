/**
 * Carteira: toda mudança de saldo passa por `postEntry`, dentro de uma transação, e grava uma linha no ledger.
 * Créditos em centavos (Int). Saldo nunca fica negativo: a condição está no próprio UPDATE.
 */
import { Prisma, type LedgerType, type PrismaClient } from "@/generated/prisma/client";

/** 1.000 créditos de boas-vindas, fictícios. */
export const WELCOME_BONUS_CENTS = 100_000;

export type Tx = Prisma.TransactionClient;

export class InsufficientFundsError extends Error {
  constructor() {
    super("saldo insuficiente");
    this.name = "InsufficientFundsError";
  }
}

export type EntryInput = {
  walletId: string;
  type: LedgerType;
  /** Positivo entra, negativo sai. */
  amountCents: number;
  refType?: string;
  refId?: string;
};

/**
 * Trava a carteira até o fim da transação e devolve o id (ou null). Quem confere um limite somando o que já
 * aconteceu (depósito, perda, valor apostado) precisa disto ANTES de somar: sem a trava, dois pedidos juntos
 * leem o mesmo uso, os dois cabem no limite e os dois passam.
 */
export async function lockWallet(tx: Tx, userId: string): Promise<string | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE`;
  return rows[0]?.id ?? null;
}

/**
 * Move saldo e grava o lançamento. Precisa rodar dentro de `$transaction`: o UPDATE trava a linha da carteira até o
 * fim da transação, então duas saídas simultâneas não passam juntas pelo teste de saldo.
 */
export async function postEntry(tx: Tx, e: EntryInput) {
  if (!Number.isSafeInteger(e.amountCents) || e.amountCents === 0) {
    throw new RangeError(`valor inválido: ${e.amountCents}`);
  }
  const updated = await tx.wallet.updateMany({
    where: {
      id: e.walletId,
      ...(e.amountCents < 0 && { balanceCents: { gte: -e.amountCents } }),
    },
    data: { balanceCents: { increment: e.amountCents } },
  });
  if (updated.count === 0) {
    const exists = await tx.wallet.count({ where: { id: e.walletId } });
    if (!exists) throw new Error(`carteira ${e.walletId} não existe`);
    throw new InsufficientFundsError();
  }
  const { balanceCents } = await tx.wallet.findUniqueOrThrow({
    where: { id: e.walletId },
    select: { balanceCents: true },
  });
  return tx.ledgerEntry.create({
    data: {
      walletId: e.walletId,
      type: e.type,
      amountCents: e.amountCents,
      balanceAfterCents: balanceCents,
      refType: e.refType ?? null,
      refId: e.refId ?? null,
    },
  });
}

/**
 * Abre a carteira com o bônus de boas-vindas. Idempotente: se já existe, devolve a que existe (também quando duas
 * chamadas correm juntas e a segunda bate na unicidade de `userId`).
 */
export async function openWallet(db: PrismaClient, userId: string) {
  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.wallet.findUnique({ where: { userId } });
      if (existing) return existing;
      const wallet = await tx.wallet.create({ data: { userId } });
      await postEntry(tx, {
        walletId: wallet.id,
        type: "DEPOSIT_DEMO",
        amountCents: WELCOME_BONUS_CENTS,
        refType: "WelcomeBonus",
      });
      return tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return db.wallet.findUniqueOrThrow({ where: { userId } });
    }
    throw e;
  }
}

/** Saldo do usuário; abre a carteira se ainda não existir (rede de segurança se o hook do cadastro falhou). */
export async function getBalanceCents(db: PrismaClient, userId: string): Promise<number> {
  const wallet =
    (await db.wallet.findUnique({ where: { userId } })) ?? (await openWallet(db, userId));
  return wallet.balanceCents;
}
