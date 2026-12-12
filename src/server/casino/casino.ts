/**
 * Cassino no banco (fase 16c): sementes do sorteio verificável e a rodada instantânea (aposta, sorteio e prêmio
 * numa transação só). Saldo pelo ledger, com `refType: "CasinoRound"`: os limites de perda e de valor apostado do
 * jogo responsável já somam o cassino junto com as apostas esportivas.
 */
import "server-only";
import { Prisma, type CasinoGame, type PrismaClient } from "@/generated/prisma/client";
import type { BetGuard, GuardBlock } from "@/server/betting/place";
import { hashSeed, newClientSeed, newServerSeed } from "@/server/domain/casino/fair";
import { InsufficientFundsError, lockWallet, postEntry, type Tx } from "@/server/wallet/wallet";

export type SeedPair = { serverSeed: string; clientSeed: string; nonce: number };

/** Margem do crash e do mines (D37): 1% padrão, 0 a 5% pelo admin. A de cada rodada fica gravada nela. */
export const CASINO_EDGE_KEY = "casinoEdgeBps";
export const CASINO_EDGE_DEFAULT_BPS = 100;
export const CASINO_EDGE_RANGE_BPS = { min: 0, max: 500 } as const;

export async function casinoEdgeBps(db: PrismaClient | Tx): Promise<number> {
  const s = await db.setting.findUnique({ where: { key: CASINO_EDGE_KEY } });
  const v = s?.value;
  return typeof v === "number" &&
    Number.isInteger(v) &&
    v >= CASINO_EDGE_RANGE_BPS.min &&
    v <= CASINO_EDGE_RANGE_BPS.max
    ? v
    : CASINO_EDGE_DEFAULT_BPS;
}

/** Semente ativa do usuário; cria a primeira se não houver. Chamar com a carteira travada (uma ativa por vez). */
async function activeSeed(tx: Tx, userId: string) {
  const found = await tx.casinoSeed.findFirst({ where: { userId, active: true } });
  if (found) return found;
  const serverSeed = newServerSeed();
  return tx.casinoSeed.create({
    data: { userId, serverSeed, serverSeedHash: hashSeed(serverSeed), clientSeed: newClientSeed() },
  });
}

export type FairState = {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  /** A última semente trocada, já revelada, para conferir as rodadas dela. */
  previous: {
    serverSeed: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: number;
  } | null;
};

export async function getFairState(db: PrismaClient, userId: string): Promise<FairState> {
  const [cur, previous] = await Promise.all([
    db.casinoSeed.findFirst({ where: { userId, active: true } }),
    db.casinoSeed.findFirst({
      where: { userId, active: false },
      orderBy: { revealedAt: "desc" },
      select: { serverSeed: true, serverSeedHash: true, clientSeed: true, nonce: true },
    }),
  ]);
  const active =
    cur ??
    (await db.$transaction(async (tx) => {
      await lockWallet(tx, userId);
      return activeSeed(tx, userId);
    }));
  return {
    serverSeedHash: active.serverSeedHash,
    clientSeed: active.clientSeed,
    nonce: active.nonce,
    previous,
  };
}

export type RotateResult = { ok: true; state: FairState } | { ok: false; code: "OPEN_ROUND" };

/**
 * Troca o par: revela a semente do servidor que estava em uso e abre outra, com a semente nova do jogador.
 * Recusa com rodada em jogo: revelar a semente no meio da mão entregaria as próximas cartas.
 */
export async function rotateSeed(
  db: PrismaClient,
  userId: string,
  clientSeed: string,
  now: Date,
): Promise<RotateResult> {
  const rotated = await db.$transaction(async (tx) => {
    await lockWallet(tx, userId);
    if (await tx.casinoRound.findFirst({ where: { userId, open: true }, select: { id: true } }))
      return false;
    await tx.casinoSeed.updateMany({
      where: { userId, active: true },
      data: { active: false, revealedAt: now },
    });
    const serverSeed = newServerSeed();
    await tx.casinoSeed.create({
      data: { userId, serverSeed, serverSeedHash: hashSeed(serverSeed), clientSeed },
    });
    return true;
  });
  if (!rotated) return { ok: false, code: "OPEN_ROUND" };
  return { ok: true, state: await getFairState(db, userId) };
}

export type RoundResult<O> =
  | {
      ok: true;
      roundId: string;
      stakeCents: number;
      payoutCents: number;
      balanceCents: number;
      outcome: O;
      nonce: number;
      serverSeedHash: string;
      clientSeed: string;
    }
  | { ok: false; code: "INSUFFICIENT_FUNDS" }
  | { ok: false; code: "OPEN_ROUND" }
  | { ok: false; code: "LIMIT"; block: GuardBlock };

class Abort extends Error {
  constructor(public readonly result: RoundResult<never>) {
    super(result.ok ? "ok" : result.code);
  }
}

/**
 * Abre uma rodada: trava a carteira, confere o jogo responsável, pega o próximo nonce, sorteia, grava a rodada,
 * debita a aposta e credita o prêmio. Repetir o mesmo `requestId` devolve a mesma rodada.
 *
 * Roleta: `resolve` já traz o prêmio. Blackjack: pode devolver `open: true` (prêmio 0, estado em `outcome`), e as
 * ações seguintes continuam a rodada. Só uma rodada aberta por jogo: com outra em jogo, devolve `OPEN_ROUND`.
 */
export async function playInstant<B extends Prisma.InputJsonValue, O extends Prisma.InputJsonValue>(
  db: PrismaClient,
  userId: string,
  input: { game: CasinoGame; requestId: string; stakeCents: number; bet: B },
  resolve: (seed: SeedPair) => { payoutCents: number; outcome: O; open?: boolean },
  now: Date,
  guard?: BetGuard,
): Promise<RoundResult<O>> {
  const again = () => findRound<O>(db, userId, input.requestId);
  const existing = await again();
  if (existing) return existing;
  try {
    return await db.$transaction(
      async (tx) => {
        const walletId = await lockWallet(tx, userId);
        if (!walletId) throw new Abort({ ok: false, code: "INSUFFICIENT_FUNDS" });
        const block = guard ? await guard(tx, userId, input.stakeCents, now) : null;
        if (block) throw new Abort({ ok: false, code: "LIMIT", block });
        const pending = await tx.casinoRound.findFirst({
          where: { userId, game: input.game, open: true },
          select: { id: true },
        });
        if (pending) throw new Abort({ ok: false, code: "OPEN_ROUND" });

        const seed = await activeSeed(tx, userId);
        const nonce = seed.nonce;
        await tx.casinoSeed.update({ where: { id: seed.id }, data: { nonce: nonce + 1 } });
        const {
          payoutCents,
          outcome,
          open = false,
        } = resolve({
          serverSeed: seed.serverSeed,
          clientSeed: seed.clientSeed,
          nonce,
        });

        const round = await tx.casinoRound.create({
          data: {
            userId,
            game: input.game,
            seedId: seed.id,
            nonce,
            stakeCents: input.stakeCents,
            payoutCents,
            bet: input.bet,
            outcome,
            clientRequestId: input.requestId,
            createdAt: now,
            open,
            settledAt: open ? null : now,
          },
        });
        let entry = await postEntry(tx, {
          walletId,
          type: "STAKE",
          amountCents: -input.stakeCents,
          refType: "CasinoRound",
          refId: round.id,
        });
        if (payoutCents > 0)
          entry = await postEntry(tx, {
            walletId,
            type: "PAYOUT",
            amountCents: payoutCents,
            refType: "CasinoRound",
            refId: round.id,
          });
        return {
          ok: true as const,
          roundId: round.id,
          stakeCents: input.stakeCents,
          payoutCents,
          balanceCents: entry.balanceAfterCents,
          outcome,
          nonce,
          serverSeedHash: seed.serverSeedHash,
          clientSeed: seed.clientSeed,
        };
      },
      { maxWait: 15_000, timeout: 15_000 },
    );
  } catch (e) {
    if (e instanceof Abort) return e.result;
    if (e instanceof InsufficientFundsError) return { ok: false, code: "INSUFFICIENT_FUNDS" };
    // Corrida com o mesmo requestId: a outra chamada já gravou.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const r = await again();
      if (r) return r;
    }
    throw e;
  }
}

async function findRound<O>(
  db: PrismaClient,
  userId: string,
  requestId: string,
): Promise<RoundResult<O> | null> {
  const r = await db.casinoRound.findUnique({
    where: { userId_clientRequestId: { userId, clientRequestId: requestId } },
    include: {
      seed: { select: { serverSeedHash: true, clientSeed: true } },
      user: { select: { wallet: { select: { balanceCents: true } } } },
    },
  });
  if (!r) return null;
  return {
    ok: true,
    roundId: r.id,
    stakeCents: r.stakeCents,
    payoutCents: r.payoutCents,
    balanceCents: r.user.wallet?.balanceCents ?? 0,
    outcome: r.outcome as O,
    nonce: r.nonce,
    serverSeedHash: r.seed.serverSeedHash,
    clientSeed: r.seed.clientSeed,
  };
}

/** Últimas rodadas do usuário num jogo (mais nova primeiro). */
export function recentRounds(db: PrismaClient, userId: string, game: CasinoGame, take = 12) {
  return db.casinoRound.findMany({
    where: { userId, game },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      nonce: true,
      stakeCents: true,
      payoutCents: true,
      outcome: true,
      createdAt: true,
      seed: { select: { serverSeedHash: true, clientSeed: true, active: true } },
    },
  });
}
