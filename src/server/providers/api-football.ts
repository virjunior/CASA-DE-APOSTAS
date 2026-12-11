/**
 * API-Football v3: só o resultado oficial dos jogos reais (os que vieram do The Odds API). Um pedido por dia de
 * jogo, com TTL; o jogo é achado pelos nomes dos times e pelo horário.
 */
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { durationMs } from "@/server/domain/events/status";
import {
  fixtureResult,
  matchFixture,
  type ApiFootballFixture,
} from "@/server/domain/providers/odds-api";
import { getJson, intHeader } from "./http";
import { ODDS_API } from "./the-odds-api";
import { claimSync, quotaRemaining, recordSync } from "./sync-state";

export const API_FOOTBALL = "api-football";
const BASE = "https://v3.football.api-sports.io";
/** Sem resultado oficial depois disso, as apostas do jogo são anuladas (o valor volta). */
export const RESULT_GRACE_MS = 24 * 3_600_000;

export async function fetchFixtures(key: string, date: string, fetchImpl?: typeof fetch) {
  const r = await getJson<{ response?: ApiFootballFixture[]; errors?: unknown }>(
    `${BASE}/fixtures?date=${date}&timezone=UTC`,
    { headers: { "x-apisports-key": key }, fetchImpl },
  );
  return { ...r, remaining: intHeader(r.headers, "x-ratelimit-requests-remaining") };
}

/** Jogos reais que já acabaram pelo relógio e ainda não têm resultado. */
async function awaitingResult(db: PrismaClient, now: Date) {
  return db.event.findMany({
    where: {
      status: { in: ["SCHEDULED", "LIVE"] },
      startsAt: { lt: new Date(now.getTime() - durationMs("futebol")) },
      details: { path: ["provider"], equals: ODDS_API },
    },
    select: {
      id: true,
      startsAt: true,
      participants: { select: { role: true, participant: { select: { name: true } } } },
    },
    orderBy: { startsAt: "asc" },
  });
}

export async function applyResults(
  db: PrismaClient,
  cfg: { key: string | null; ttlSeconds: number; reserve: number; maxDatesPerRun: number },
  now: Date,
  fetchImpl?: typeof fetch,
): Promise<{ finished: number; voided: number; requests: number }> {
  const events = await awaitingResult(db, now);
  let finished = 0;
  let voided = 0;
  let requests = 0;

  const byDate = new Map<string, typeof events>();
  for (const e of events) {
    const d = e.startsAt.toISOString().slice(0, 10);
    byDate.set(d, [...(byDate.get(d) ?? []), e]);
  }

  for (const [date, list] of byDate) {
    let fixtures: ApiFootballFixture[] | null = null;
    const left = await quotaRemaining(db, API_FOOTBALL);
    if (
      cfg.key &&
      requests < cfg.maxDatesPerRun &&
      (left === null || left > cfg.reserve) &&
      (await claimSync(db, API_FOOTBALL, `fixtures:${date}`, cfg.ttlSeconds, now))
    ) {
      requests++;
      const r = await fetchFixtures(cfg.key, date, fetchImpl);
      await recordSync(db, API_FOOTBALL, `fixtures:${date}`, {
        quotaRemaining: r.remaining,
        error: r.ok ? null : r.error,
      });
      if (r.ok) fixtures = r.data.response ?? [];
    }

    for (const e of list) {
      const name = (role: string) =>
        e.participants.find((p) => p.role === role)?.participant.name ?? "";
      const f =
        fixtures &&
        matchFixture({ startsAt: e.startsAt, home: name("HOME"), away: name("AWAY") }, fixtures);
      const result = f ? fixtureResult(f) : null;
      if (result?.kind === "FINAL") {
        await db.event.update({
          where: { id: e.id },
          data: { status: "FINISHED", homeScore: result.home, awayScore: result.away },
        });
        finished++;
      } else if (
        result?.kind === "VOID" ||
        now.getTime() > e.startsAt.getTime() + durationMs("futebol") + RESULT_GRACE_MS
      ) {
        await db.event.update({ where: { id: e.id }, data: { status: "CANCELLED" } });
        voided++;
      }
    }
  }
  return { finished, voided, requests };
}
