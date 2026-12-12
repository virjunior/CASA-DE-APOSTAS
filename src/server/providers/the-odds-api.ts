/**
 * The Odds API v4: jogos de futebol reais com odds de mercado. O 1X2 e a linha de 2,5 gols vêm do consenso das
 * casas (sem a margem delas, com a nossa); os outros mercados saem do motor, com ratings ajustados a esse consenso.
 */
import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { applyMargin } from "@/server/domain/odds/margin";
import { footballMatchMarkets, type MarketSpec } from "@/server/domain/odds/markets";
import {
  consensusMatchResult,
  consensusOver,
  fitFootballRatings,
  type OddsApiEvent,
} from "@/server/domain/providers/odds-api";
import { getJson, intHeader } from "./http";

export const ODDS_API = "the-odds-api";
const BASE = "https://api.the-odds-api.com/v4";

export async function fetchSportOdds(key: string, sportKey: string, fetchImpl?: typeof fetch) {
  const url =
    `${BASE}/sports/${encodeURIComponent(sportKey)}/odds/?apiKey=${encodeURIComponent(key)}` +
    `&regions=eu&markets=h2h,totals&oddsFormat=decimal&dateFormat=iso`;
  const r = await getJson<OddsApiEvent[]>(url, { fetchImpl });
  return {
    ...r,
    used: intHeader(r.headers, "x-requests-used"),
    remaining: intHeader(r.headers, "x-requests-remaining"),
  };
}

function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 2_147_483_645) + 1;
}

/** Mercados de um jogo real: motor pelos ratings ajustados, com 1X2 e 2,5 gols trocados pelo consenso. */
export function providerFootballMarkets(
  ev: OddsApiEvent,
  marginBps: number,
): {
  specs: (MarketSpec & { fromProvider: boolean })[];
  ratings: { home: number; away: number };
} | null {
  const c = consensusMatchResult(ev);
  if (!c) return null;
  const ratings = fitFootballRatings(c.home, c.away);
  const over25 = consensusOver(ev, 250);
  const specs = footballMatchMarkets(
    { name: ev.home_team, rating: ratings.home },
    { name: ev.away_team, rating: ratings.away },
    marginBps,
  ).map((m) => {
    if (m.type === "MATCH_RESULT") {
      const probs = [c.home, c.draw, c.away];
      const odds = applyMargin(probs, marginBps);
      return {
        ...m,
        fromProvider: true,
        selections: m.selections.map((s, i) => ({
          ...s,
          probability: probs[i]!,
          oddMilli: odds[i]!,
        })),
      };
    }
    if (m.type === "TOTALS" && m.lineX100 === 250 && over25 !== null) {
      const probs = [over25, 1 - over25];
      const odds = applyMargin(probs, marginBps);
      return {
        ...m,
        fromProvider: true,
        selections: m.selections.map((s, i) => ({
          ...s,
          probability: probs[i]!,
          oddMilli: odds[i]!,
        })),
      };
    }
    return { ...m, fromProvider: false };
  });
  return { specs, ratings };
}

/**
 * Nome e país das ligas conhecidas: a API manda o título curto em inglês ("EPL"). País em ISO-3166; a Inglaterra não
 * tem código alfa-2 próprio, então usa a subdivisão `GB-ENG` (a tela traduz).
 */
const KNOWN_LEAGUES: Record<string, { name: string; country: string }> = {
  soccer_epl: { name: "Premier League", country: "GB-ENG" },
  soccer_brazil_campeonato: { name: "Brasileirão Série A", country: "BR" },
};

/** Grava (ou atualiza) os jogos futuros. Devolve quantos jogos novos e quantos atualizados. */
export async function importOddsEvents(
  db: PrismaClient,
  sportKey: string,
  events: readonly OddsApiEvent[],
  marginBps: number,
  now: Date,
): Promise<{ created: number; updated: number }> {
  const sport = await db.sport.findUnique({ where: { slug: "futebol" }, select: { id: true } });
  if (!sport) return { created: 0, updated: 0 };
  let created = 0;
  let updated = 0;

  for (const ev of events) {
    const startsAt = new Date(ev.commence_time);
    if (!(startsAt > now)) continue;
    const built = providerFootballMarkets(ev, marginBps);
    if (!built) continue;

    const known = KNOWN_LEAGUES[sportKey];
    const competition = await db.competition.upsert({
      where: { sportId_slug: { sportId: sport.id, slug: `real-${sportKey.replace(/_/g, "-")}` } },
      update: known ? { name: known.name, country: known.country } : {},
      create: {
        sportId: sport.id,
        slug: `real-${sportKey.replace(/_/g, "-")}`,
        name: known?.name ?? ev.sport_title ?? sportKey,
        country: known?.country ?? null,
        tier: 1,
        externalIds: { [ODDS_API]: sportKey },
      },
      select: { id: true },
    });

    const team = async (name: string, rating: number) => {
      const found = await db.participant.findFirst({
        where: { sportId: sport.id, kind: "TEAM", externalIds: { path: [ODDS_API], equals: name } },
        select: { id: true },
      });
      if (found) {
        await db.participant.update({ where: { id: found.id }, data: { rating } });
        return found.id;
      }
      const p = await db.participant.create({
        data: { sportId: sport.id, kind: "TEAM", name, rating, externalIds: { [ODDS_API]: name } },
        select: { id: true },
      });
      return p.id;
    };
    const homeId = await team(ev.home_team, built.ratings.home);
    const awayId = await team(ev.away_team, built.ratings.away);

    const existing = await db.event.findFirst({
      where: { externalIds: { path: [ODDS_API], equals: ev.id } },
      select: {
        id: true,
        markets: {
          select: {
            type: true,
            lineX100: true,
            selections: { select: { id: true, code: true, oddMilli: true } },
          },
        },
      },
    });

    if (existing) {
      // Atualiza horário e as odds que vieram do mercado; guarda o histórico quando a odd muda.
      await db.$transaction(async (tx) => {
        await tx.event.update({ where: { id: existing.id }, data: { startsAt } });
        for (const spec of built.specs) {
          const m = existing.markets.find(
            (x) => x.type === spec.type && x.lineX100 === spec.lineX100,
          );
          if (!m) continue;
          for (const s of spec.selections) {
            const cur = m.selections.find((x) => x.code === s.code);
            if (!cur || cur.oddMilli === s.oddMilli) continue;
            await tx.selection.update({
              where: { id: cur.id },
              data: { oddMilli: s.oddMilli, probability: s.probability },
            });
            await tx.oddsHistory.create({ data: { selectionId: cur.id, oddMilli: s.oddMilli } });
          }
        }
      });
      updated++;
      continue;
    }

    await db.event.create({
      data: {
        competitionId: competition.id,
        startsAt,
        simSeed: seedOf(ev.id),
        externalIds: { [ODDS_API]: ev.id },
        details: { provider: ODDS_API },
        participants: {
          create: [
            { participantId: homeId, role: "HOME" },
            { participantId: awayId, role: "AWAY" },
          ],
        },
        markets: {
          create: built.specs.map((m, i) => ({
            type: m.type,
            lineX100: m.lineX100,
            marginBps: m.marginBps,
            source: m.fromProvider ? ("PROVIDER" as const) : ("ENGINE" as const),
            sortOrder: i,
            selections: {
              create: m.selections.map((s, j) => ({
                code: s.code,
                label: s.label,
                oddMilli: s.oddMilli,
                probability: s.probability,
                sortOrder: j,
              })),
            },
          })),
        },
      },
    });
    created++;
  }
  return { created, updated };
}
