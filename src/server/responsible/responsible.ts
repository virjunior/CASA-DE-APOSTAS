/**
 * Jogo responsável no banco: lê e grava os limites, mede o uso na janela pelo extrato e bloqueia aposta e crédito.
 * As regras estão em `@/server/domain/responsible/limits` (puras, testadas).
 */
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { formatCredits } from "@/lib/format";
import type { BetGuard } from "@/server/betting/place";
import {
  checkDeposit,
  checkStake,
  COOLDOWN_MS,
  DAY_MS,
  exclusionUntil,
  NO_LIMITS,
  PERIOD_DAYS,
  planLimitChange,
  sessionStart,
  settlePending,
  usageFromLedger,
  type Block,
  type Limits,
  type PeriodDays,
  type Usage,
} from "@/server/domain/responsible/limits";
import { notify } from "@/server/notifications/notifications";
import { lockWallet, postEntry } from "@/server/wallet/wallet";

type Db = PrismaClient | Prisma.TransactionClient;

export type ResponsibleState = {
  limits: Limits;
  pending: Partial<Limits> | null;
  pendingFrom: Date | null;
  selfExcludedUntil: Date | null;
  usage: Usage;
};

const toPeriod = (n: number): PeriodDays =>
  (PERIOD_DAYS as readonly number[]).includes(n) ? (n as PeriodDays) : 7;

function pendingFromJson(v: Prisma.JsonValue | null): Partial<Limits> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: Partial<Limits> = {};
  const o = v as Record<string, unknown>;
  if (typeof o.periodDays === "number") out.periodDays = toPeriod(o.periodDays);
  for (const k of [
    "depositLimitCents",
    "lossLimitCents",
    "stakeLimitCents",
    "sessionLimitMin",
  ] as const)
    if (k in o && (o[k] === null || typeof o[k] === "number")) out[k] = o[k] as number | null;
  return Object.keys(out).length ? out : null;
}

/**
 * Estado atual, já com o pendente aplicado se o prazo venceu (grava a troca e avisa a pessoa). Dentro de uma
 * transação, lê com a mesma visão da aposta que está sendo feita.
 */
export async function getResponsible(db: Db, userId: string, now: Date): Promise<ResponsibleState> {
  const row = await db.responsibleSettings.findUnique({ where: { userId } });
  const stored: Limits = row
    ? {
        periodDays: toPeriod(row.periodDays),
        depositLimitCents: row.depositLimitCents,
        lossLimitCents: row.lossLimitCents,
        stakeLimitCents: row.stakeLimitCents,
        sessionLimitMin: row.sessionLimitMin,
      }
    : NO_LIMITS;
  const settled = settlePending(
    stored,
    pendingFromJson(row?.pendingLimits ?? null),
    row?.pendingFrom ?? null,
    now,
  );
  if (settled.applied) {
    const done = await db.responsibleSettings.updateMany({
      where: { userId, pendingFrom: row!.pendingFrom },
      data: { ...settled.limits, pendingLimits: Prisma.DbNull, pendingFrom: null },
    });
    if (done.count)
      await notify(db, userId, {
        type: "SYSTEM",
        title: "Limites atualizados",
        body: "O prazo de 24 horas acabou e os limites que você afrouxou passaram a valer.",
        href: "/jogo-responsavel",
      });
  }
  const limits = settled.limits;
  const entries = await db.ledgerEntry.findMany({
    where: {
      wallet: { userId },
      createdAt: { gte: new Date(now.getTime() - limits.periodDays * DAY_MS) },
      type: { in: ["DEPOSIT_DEMO", "DEPOSIT_PIX", "STAKE", "PAYOUT", "CASHOUT", "REFUND"] },
      // O bônus de boas-vindas não conta como crédito adicionado.
      NOT: { refType: "WelcomeBonus" },
    },
    select: { type: true, amountCents: true },
  });
  return {
    limits,
    pending: settled.pending,
    pendingFrom: settled.applied ? null : (row?.pendingFrom ?? null),
    selfExcludedUntil: row?.selfExcludedUntil ?? null,
    usage: usageFromLedger(entries),
  };
}

/** Quando a pessoa está autoexcluída agora; null se não está. Barato: uma linha. */
export async function excludedUntil(db: Db, userId: string, now: Date): Promise<Date | null> {
  const row = await db.responsibleSettings.findUnique({
    where: { userId },
    select: { selfExcludedUntil: true },
  });
  const until = row?.selfExcludedUntil ?? null;
  return until && until > now ? until : null;
}

/** Gancho do `placeBets`: roda na transação da aposta, antes de debitar. */
export function responsibleGuard(): BetGuard {
  return async (tx, userId, stakeCents, now) => {
    const s = await getResponsible(tx, userId, now);
    const sessionStartedAt =
      s.limits.sessionLimitMin === null ? null : await playSessionStart(tx, userId, now);
    return checkStake({
      limits: s.limits,
      usage: s.usage,
      stakeCents,
      now,
      sessionStartedAt,
      selfExcludedUntil: s.selfExcludedUntil,
    });
  };
}

/**
 * Início da sessão de jogo pelas apostas e rodadas de cassino recentes (ver `sessionStart`). Olha no máximo 24 h
 * para trás.
 */
export async function playSessionStart(db: Db, userId: string, now: Date): Promise<Date | null> {
  const since = new Date(now.getTime() - DAY_MS);
  // Em sequência: roda dentro da transação da aposta, que tem uma conexão só.
  const bets = await db.bet.findMany({
    where: { userId, placedAt: { gte: since, lte: now } },
    orderBy: { placedAt: "desc" },
    select: { placedAt: true },
    take: 1000,
  });
  const rounds = await db.casinoRound.findMany({
    where: { userId, createdAt: { gte: since, lte: now } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
    take: 1000,
  });
  const times = [...bets.map((b) => b.placedAt), ...rounds.map((r) => r.createdAt)].sort(
    (a, b) => b.getTime() - a.getTime(),
  );
  return sessionStart(times, now);
}

/** Aviso de limite atingido: no máximo um por tipo a cada 24 h, para não virar enxurrada. */
export async function notifyBlock(db: PrismaClient, userId: string, block: Block, now: Date) {
  if (block.code === "SELF_EXCLUDED") return;
  const recent = await db.notification.count({
    where: {
      userId,
      type: "LIMIT_REACHED",
      title: blockTitle(block),
      createdAt: { gte: new Date(now.getTime() - DAY_MS) },
    },
  });
  if (recent) return;
  await notify(db, userId, {
    type: "LIMIT_REACHED",
    title: blockTitle(block),
    body: block.message,
    href: "/jogo-responsavel",
  });
}

function blockTitle(b: Block) {
  return {
    SELF_EXCLUDED: "Autoexclusão",
    STAKE_LIMIT: "Limite de valor apostado atingido",
    LOSS_LIMIT: "Limite de perda atingido",
    SESSION_LIMIT: "Limite de sessão atingido",
    DEPOSIT_LIMIT: "Limite de créditos atingido",
  }[b.code];
}

export type SaveLimitsResult = {
  ok: true;
  pending: Partial<Limits> | null;
  pendingFrom: Date | null;
};

/** Grava o pedido: o que aperta já vale; o que afrouxa substitui o pendente anterior e conta 24 h de novo. */
export async function saveLimits(
  db: PrismaClient,
  userId: string,
  requested: Limits,
  now: Date,
): Promise<SaveLimitsResult> {
  return db.$transaction(async (tx) => {
    const s = await getResponsible(tx, userId, now);
    const { apply, pending } = planLimitChange(s.limits, requested);
    const pendingFrom = pending ? new Date(now.getTime() + COOLDOWN_MS) : null;
    const data = {
      ...apply,
      pendingLimits: pending ?? Prisma.DbNull,
      pendingFrom,
    };
    await tx.responsibleSettings.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });
    return { ok: true, pending, pendingFrom };
  });
}

export async function selfExclude(db: PrismaClient, userId: string, days: number, now: Date) {
  return db.$transaction(async (tx) => {
    const current = await excludedUntil(tx, userId, now);
    const until = exclusionUntil(current, days, now);
    await tx.responsibleSettings.upsert({
      where: { userId },
      create: { userId, selfExcludedUntil: until },
      update: { selfExcludedUntil: until },
    });
    await notify(tx, userId, {
      type: "SYSTEM",
      title: "Autoexclusão ativada",
      body: "Apostas e créditos ficam bloqueados até o fim do prazo. Se precisar conversar, procure ajuda.",
      href: "/jogo-responsavel",
    });
    return until;
  });
}

/** Valores fixos de crédito fictício que a pessoa pode adicionar. */
export const DEPOSIT_OPTIONS_CENTS = [10_000, 50_000, 100_000] as const;
/** Teto de saldo: crédito fictício, mas sem virar número sem sentido. */
export const MAX_BALANCE_CENTS = 1_000_000;

export type DepositResult =
  | { ok: true; balanceCents: number }
  | { ok: false; code: Block["code"] | "MAX_BALANCE"; message: string };

export async function depositDemo(
  db: PrismaClient,
  userId: string,
  amountCents: number,
  now: Date,
): Promise<DepositResult> {
  const result = await db.$transaction(async (tx): Promise<DepositResult> => {
    // Trava antes de somar os depósitos do período: dois pedidos juntos não passam do limite.
    await lockWallet(tx, userId);
    const s = await getResponsible(tx, userId, now);
    const block = checkDeposit({
      limits: s.limits,
      usage: s.usage,
      amountCents,
      now,
      selfExcludedUntil: s.selfExcludedUntil,
    });
    if (block) return { ok: false, ...block };
    const wallet = await tx.wallet.findUnique({ where: { userId } });
    if (!wallet) return { ok: false, code: "MAX_BALANCE", message: "Carteira não encontrada." };
    if (wallet.balanceCents + amountCents > MAX_BALANCE_CENTS)
      return {
        ok: false,
        code: "MAX_BALANCE",
        message: `O saldo de demonstração vai até ${formatCredits(MAX_BALANCE_CENTS)} créditos.`,
      };
    const entry = await postEntry(tx, {
      walletId: wallet.id,
      type: "DEPOSIT_DEMO",
      amountCents,
      refType: "DemoDeposit",
    });
    return { ok: true, balanceCents: entry.balanceAfterCents };
  });
  if (!result.ok && result.code !== "MAX_BALANCE")
    await notifyBlock(db, userId, { code: result.code, message: result.message }, now);
  return result;
}
