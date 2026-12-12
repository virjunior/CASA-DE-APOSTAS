/**
 * Catálogo rolante no banco (D35). Roda no cron diário e em `pnpm db:roll`.
 * - Cria a grade dos dias (hoje + horizonte) em que a competição ainda não tem jogo. Ids fixos: rodar de novo não duplica.
 * - Limpa o que passou de 14 dias sem aposta, para o banco grátis não encher: partida perde os mercados (fica o
 *   placar, que alimenta a tabela), páreo sai inteiro. Evento com aposta fica intacto (histórico).
 * Sem "server-only": o script de linha de comando usa o mesmo código.
 */
import type { PrismaClient } from "@/generated/prisma/client";
import type { SportSlug } from "@/server/domain/events/status";
import { HOUSE_MARGIN_BPS, RACE_MARGIN_BPS } from "./catalog";
import {
  localDay,
  localDayStart,
  rollDay,
  rollDays,
  rollsCompetition,
  type RollParticipant,
  type RollRacing,
  type RollRows,
} from "./roll";

export type RollReport = { created: number; deleted: { markets: number; races: number } };

const DAY = 24 * 60 * 60_000;

export async function rollCatalog(
  db: PrismaClient,
  now: Date,
  { horizonDays = 7, keepDays = 14 }: { horizonDays?: number; keepDays?: number } = {},
): Promise<RollReport> {
  const settings = new Map(
    (
      await db.setting.findMany({ where: { key: { in: ["houseMarginBps", "raceMarginBps"] } } })
    ).map((s) => [s.key, s.value]),
  );
  const bps = (key: string, fallback: number) => {
    const v = settings.get(key);
    return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : fallback;
  };
  const marginBps = bps("houseMarginBps", HOUSE_MARGIN_BPS);
  const raceMarginBps = bps("raceMarginBps", RACE_MARGIN_BPS);

  const comps = (
    await db.competition.findMany({
      select: { id: true, slug: true, sportId: true, sport: { select: { slug: true } } },
    })
  ).filter((c) => rollsCompetition(c.slug));

  const days = rollDays(now, horizonDays);
  const existing = await db.event.findMany({
    where: {
      competitionId: { in: comps.map((c) => c.id) },
      startsAt: {
        gte: new Date(localDayStart(days[0]!)),
        lt: new Date(localDayStart(days.at(-1)!) + DAY),
      },
    },
    select: { competitionId: true, startsAt: true },
  });
  const busy = new Set(existing.map((e) => `${e.competitionId}|${localDay(e.startsAt)}`));

  const pick = { id: true, name: true, rating: true } as const;
  const racing: RollRacing = {
    horses: await db.participant.findMany({
      where: { kind: "HORSE", sport: { slug: "turfe" } },
      select: pick,
      orderBy: { id: "asc" },
    }),
    jockeys: await db.participant.findMany({
      where: { kind: "JOCKEY", sport: { slug: "turfe" } },
      select: pick,
      orderBy: { id: "asc" },
    }),
    trainers: await db.participant.findMany({
      where: { kind: "TRAINER", sport: { slug: "turfe" } },
      select: pick,
      orderBy: { id: "asc" },
    }),
  };

  const rows: RollRows = {
    events: [],
    eventParticipants: [],
    markets: [],
    selections: [],
    raceRunners: [],
  };
  const pools = await Promise.all(
    comps.map((c) => (c.sport.slug === "turfe" ? [] : poolFor(db, c.id, c.sportId))),
  );
  for (const [i, c] of comps.entries()) {
    const sportSlug = c.sport.slug as SportSlug;
    const pool = pools[i]!;
    for (const day of days.filter((d) => !busy.has(`${c.id}|${d}`))) {
      const r = rollDay({
        comp: { id: c.id, slug: c.slug, sportSlug, pool },
        day,
        now,
        marginBps,
        raceMarginBps,
        racing,
      });
      for (const k of Object.keys(rows) as (keyof RollRows)[]) (rows[k] as unknown[]).push(...r[k]);
    }
  }

  return db.$transaction(
    async (tx) => {
      let created = 0;
      if (rows.events.length) {
        created = (await tx.event.createMany({ data: rows.events, skipDuplicates: true })).count;
        await tx.eventParticipant.createMany({
          data: rows.eventParticipants,
          skipDuplicates: true,
        });
        await tx.market.createMany({ data: rows.markets, skipDuplicates: true });
        await tx.selection.createMany({ data: rows.selections, skipDuplicates: true });
        await tx.raceRunner.createMany({ data: rows.raceRunners, skipDuplicates: true });
      }
      // Limpeza do que é antigo e nunca recebeu aposta (BetLeg trava o apagamento de qualquer jeito).
      // Partida fica, sem mercados: a tabela, a forma e o confronto direto saem dos jogos encerrados (stats.ts).
      // Páreo sai inteiro: não entra em estatística nenhuma.
      const stale = {
        startsAt: { lt: new Date(now.getTime() - keepDays * DAY) },
        markets: { none: { selections: { some: { legs: { some: {} } } } } },
      };
      const markets = await tx.market.deleteMany({
        where: { event: { ...stale, kind: "MATCH" } },
      });
      const races = (
        await tx.event.findMany({ where: { ...stale, kind: "RACE" }, select: { id: true } })
      ).map((e) => e.id);
      if (races.length) {
        await tx.favorite.deleteMany({ where: { entityType: "EVENT", entityId: { in: races } } });
        await tx.event.deleteMany({ where: { id: { in: races } } });
      }
      return { created, deleted: { markets: markets.count, races: races.length } };
    },
    { timeout: 60_000, maxWait: 15_000 },
  );
}

/** Quem já jogou nesta competição; sem histórico, todos do esporte que não são de turfe. */
async function poolFor(db: PrismaClient, competitionId: string, sportId: string) {
  const pick = { id: true, name: true, rating: true } as const;
  const played: RollParticipant[] = await db.participant.findMany({
    where: { events: { some: { role: { in: ["HOME", "AWAY"] }, event: { competitionId } } } },
    select: pick,
    orderBy: { id: "asc" },
  });
  if (played.length >= 2) return played;
  return db.participant.findMany({
    where: { sportId, kind: { in: ["TEAM", "PLAYER", "FIGHTER"] } },
    select: pick,
    orderBy: { id: "asc" },
  });
}
