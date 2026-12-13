/**
 * Gravar apostas. Tudo numa transação: confere seleções e odds atuais, calcula o retorno com a odd do banco,
 * cria a aposta e debita a carteira (ledger). Se qualquer parte falha, nada é gravado.
 */
import "server-only";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  assertStake,
  comboReturnCents,
  MAX_RETURN_CENTS,
  oddsChangeAccepted,
  quoteMultiple,
  quoteSingle,
  quoteSystem,
  SlipError,
  type Leg,
  type OddsPolicy,
  type Quote,
} from "@/server/domain/betting/slip";
import { eventStatusAt } from "@/server/domain/events/status";
import { currentMarketOdds } from "@/server/live/live";
import { BUILDER_ERRORS } from "@/server/domain/betting/builder";
import { builderQuoteFromRows, builderSelectionInclude } from "./builder";
import { InsufficientFundsError, lockWallet, postEntry, type Tx } from "@/server/wallet/wallet";
import { checkRiskLimits, rebalanceMarkets, riskRules } from "@/server/risk/risk";

export type PlaceInput = {
  requestId: string;
  policy: OddsPolicy;
  selections: { selectionId: string; oddMilli: number }[];
} & (
  | { mode: "single"; stakes: Record<string, number> }
  | { mode: "multiple"; stakeCents: number }
  | { mode: "system"; k: number; stakePerLineCents: number }
  /** "Criar aposta": `oddMilli` é a odd combinada que o apostador viu. */
  | { mode: "builder"; stakeCents: number; oddMilli: number }
);

export type PlaceResult =
  | { ok: true; betIds: string[]; stakeCents: number; potentialReturnCents: number }
  | { ok: false; code: "ODDS_CHANGED"; changes: Record<string, number> }
  | { ok: false; code: "CLOSED"; selectionIds: string[] }
  | { ok: false; code: "INSUFFICIENT_FUNDS" | "BLOCKED" }
  | { ok: false; code: "BUILDER"; message: string }
  | { ok: false; code: "LIMIT"; block: GuardBlock }
  /** Limite da casa (fase 18, D45): por mercado, por seleção ou pelo perfil do apostador. */
  | { ok: false; code: "RISK"; message: string }
  | { ok: false; code: SlipError["code"]; message: string };

/** Erro que aborta a transação levando uma resposta pronta. */
class Abort extends Error {
  constructor(public readonly result: PlaceResult) {
    super(result.ok ? "ok" : result.code);
  }
}

/** Motivo de bloqueio do jogo responsável (código e texto pronto para a tela). */
export type GuardBlock = { code: string; message: string };

/** Gancho de jogo responsável (fase 12): devolve o bloqueio se o usuário não pode apostar este valor agora. */
export type BetGuard = (
  tx: Tx,
  userId: string,
  stakeCents: number,
  now: Date,
) => Promise<GuardBlock | null>;

export async function placeBets(
  db: PrismaClient,
  userId: string,
  input: PlaceInput,
  now = new Date(),
  guard?: BetGuard,
): Promise<PlaceResult> {
  // Idempotência: o mesmo envio repetido devolve o que já foi gravado.
  const existing = await db.bet.findMany({
    where: { userId, clientRequestId: { startsWith: input.requestId } },
    select: { id: true, stakeCents: true, potentialReturnCents: true },
  });
  if (existing.length) return summary(existing);

  try {
    return await db.$transaction(
      async (tx) => {
        const ids = input.selections.map((s) => s.selectionId);
        if (new Set(ids).size !== ids.length)
          throw new Abort({ ok: false, code: "STAKE_INVALID", message: "seleção repetida" });
        const rows = await tx.selection.findMany({
          where: { id: { in: ids } },
          include: builderSelectionInclude,
        });
        // Odd e situação de agora: ao vivo é calculada, antes do início é a do banco (a mesma conta do SSE).
        const byId = new Map(
          rows.map((r) => {
            const cur = currentMarketOdds(r.market.event, r.market, now);
            return [r.id, { ...r, oddMilli: cur.odds[r.id] ?? r.oddMilli, open: cur.open }];
          }),
        );

        // Fechadas: sumiu, mercado fechado ou suspenso, ou evento já acabou.
        const closed = ids.filter((id) => {
          const r = byId.get(id);
          if (!r || !r.open || r.result !== "PENDING") return true;
          const ev = r.market.event;
          const st = eventStatusAt(
            { startsAt: ev.startsAt, status: ev.status, sportSlug: ev.competition.sport.slug },
            now,
          );
          return st === "FINISHED" || st === "CANCELLED";
        });
        if (closed.length) throw new Abort({ ok: false, code: "CLOSED", selectionIds: closed });

        // Criar aposta: a odd que importa é a combinada, recalculada aqui com as mesmas linhas.
        let builderOdd: number | null = null;
        if (input.mode === "builder") {
          const q = builderQuoteFromRows(rows, ids, now);
          if (!q.ok)
            throw new Abort({ ok: false, code: "BUILDER", message: BUILDER_ERRORS[q.code] });
          if (!oddsChangeAccepted(input.oddMilli, q.oddMilli, input.policy))
            throw new Abort({ ok: false, code: "ODDS_CHANGED", changes: { builder: q.oddMilli } });
          builderOdd = q.oddMilli;
        }

        // Odds: compara com a que o apostador viu (no builder, a de cada perna é só registro).
        const changes: Record<string, number> = {};
        for (const s of input.mode === "builder" ? [] : input.selections) {
          const cur = byId.get(s.selectionId)!.oddMilli;
          if (!oddsChangeAccepted(s.oddMilli, cur, input.policy)) changes[s.selectionId] = cur;
        }
        if (Object.keys(changes).length)
          throw new Abort({ ok: false, code: "ODDS_CHANGED", changes });

        const legs: Leg[] = input.selections.map((s) => {
          const r = byId.get(s.selectionId)!;
          return { selectionId: r.id, eventId: r.market.eventId, oddMilli: r.oddMilli };
        });

        // Monta as apostas com a odd atual do banco.
        type Draft = {
          kind: "SINGLE" | "MULTIPLE" | "SYSTEM" | "BUILDER";
          systemSpec?: string;
          combinedOddMilli?: number;
          quote: Quote;
          legs: Leg[];
        };
        const drafts: Draft[] = [];
        if (input.mode === "single") {
          for (const l of legs) {
            const stake = input.stakes[l.selectionId];
            if (stake === undefined) continue;
            drafts.push({ kind: "SINGLE", quote: quoteSingle(l, stake), legs: [l] });
          }
          if (!drafts.length) throw new SlipError("EMPTY", "nenhum valor informado");
        } else if (input.mode === "multiple") {
          drafts.push({ kind: "MULTIPLE", quote: quoteMultiple(legs, input.stakeCents), legs });
        } else if (input.mode === "builder") {
          assertStake(input.stakeCents);
          const ret = comboReturnCents(input.stakeCents, [builderOdd!]);
          if (ret > MAX_RETURN_CENTS)
            throw new SlipError("RETURN_TOO_HIGH", "retorno acima do limite");
          drafts.push({
            kind: "BUILDER",
            combinedOddMilli: builderOdd!,
            quote: {
              stakeCents: input.stakeCents,
              potentialReturnCents: ret,
              oddMilli: builderOdd,
              lines: 1,
            },
            legs,
          });
        } else {
          drafts.push({
            kind: "SYSTEM",
            systemSpec: `${input.k}/${legs.length}`,
            quote: quoteSystem(legs, input.k, input.stakePerLineCents),
            legs,
          });
        }

        const total = drafts.reduce((a, d) => a + d.quote.stakeCents, 0);
        // Trava antes de conferir os limites: eles somam o que já foi apostado (ver lockWallet).
        const walletId = await lockWallet(tx, userId);
        if (!walletId) throw new Abort({ ok: false, code: "INSUFFICIENT_FUNDS" });
        const wallet = { id: walletId };
        const block = guard ? await guard(tx, userId, total, now) : null;
        if (block) throw new Abort({ ok: false, code: "LIMIT", block });

        // Limites da casa (fase 18): por mercado e perfil do apostador, e pagamento máximo por seleção.
        const rules = await riskRules(tx);
        const riskBlock = await checkRiskLimits(
          tx,
          userId,
          drafts.map((d) => ({
            kind: d.kind,
            stakeCents: d.quote.stakeCents,
            potentialReturnCents: d.quote.potentialReturnCents,
            selectionIds: d.legs.map((l) => l.selectionId),
          })),
          rows.map((r) => ({
            id: r.id,
            label: r.label,
            marketId: r.marketId,
            type: r.market.type,
            lineX100: r.market.lineX100,
          })),
          rules,
          now,
        );
        if (riskBlock) throw new Abort({ ok: false, code: "RISK", message: riskBlock.message });

        const created: { id: string; stakeCents: number; potentialReturnCents: number }[] = [];
        for (const [i, d] of drafts.entries()) {
          const bet = await tx.bet.create({
            data: {
              userId,
              kind: d.kind,
              systemSpec: d.systemSpec ?? null,
              combinedOddMilli: d.combinedOddMilli ?? null,
              stakeCents: d.quote.stakeCents,
              potentialReturnCents: d.quote.potentialReturnCents,
              clientRequestId: drafts.length > 1 ? `${input.requestId}:${i}` : input.requestId,
              legs: {
                create: d.legs.map((l) => ({
                  selectionId: l.selectionId,
                  oddMilliAtPlacement: l.oddMilli,
                })),
              },
            },
            select: { id: true, stakeCents: true, potentialReturnCents: true },
          });
          await postEntry(tx, {
            walletId: wallet.id,
            type: "STAKE",
            amountCents: -bet.stakeCents,
            refType: "Bet",
            refId: bet.id,
          });
          created.push(bet);
        }
        // O dinheiro novo mexe nas odds dos mercados (a próxima pessoa já vê a odd nova).
        await rebalanceMarkets(
          tx,
          rows.map((r) => r.marketId),
          rules,
          now,
        );
        return summary(created);
      },
      { maxWait: 15_000, timeout: 15_000 },
    );
  } catch (e) {
    if (e instanceof Abort) return e.result;
    if (e instanceof SlipError) return { ok: false, code: e.code, message: e.message };
    if (e instanceof InsufficientFundsError) return { ok: false, code: "INSUFFICIENT_FUNDS" };
    // Corrida com o mesmo requestId: a outra chamada já gravou.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const again = await db.bet.findMany({
        where: { userId, clientRequestId: { startsWith: input.requestId } },
        select: { id: true, stakeCents: true, potentialReturnCents: true },
      });
      if (again.length) return summary(again);
    }
    throw e;
  }
}

function summary(
  bets: { id: string; stakeCents: number; potentialReturnCents: number }[],
): PlaceResult {
  return {
    ok: true,
    betIds: bets.map((b) => b.id),
    stakeCents: bets.reduce((a, b) => a + b.stakeCents, 0),
    potentialReturnCents: bets.reduce((a, b) => a + b.potentialReturnCents, 0),
  };
}

export { Abort as BetAbort };
