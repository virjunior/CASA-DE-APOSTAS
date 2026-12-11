import { describe, expect, it } from "vitest";
import { MAX_ODD_MILLI, MIN_ODD_MILLI } from "@/server/domain/odds/margin";
import { buildCatalog, roundRobin } from "./catalog";

const now = new Date("2026-12-11T15:20:00Z");
const catalog = buildCatalog({ seed: 42, now });

describe("roundRobin", () => {
  it("todos se enfrentam uma vez em cada turno, sem jogar duas vezes na rodada", () => {
    const rounds = roundRobin(6);
    expect(rounds).toHaveLength(10);
    const pairs = new Set<string>();
    for (const round of rounds) {
      const seen = round.flat();
      expect(new Set(seen).size).toBe(6);
      for (const [a, b] of round) pairs.add(`${a}-${b}`);
    }
    expect(pairs.size).toBe(30); // 6×5 jogos com mando
  });
});

describe("buildCatalog", () => {
  it("é determinístico e depende da semente", () => {
    expect(buildCatalog({ seed: 42, now })).toEqual(catalog);
    expect(buildCatalog({ seed: 7, now }).participants).not.toEqual(catalog.participants);
  });

  it("ids únicos e chaves estrangeiras válidas", () => {
    const ids = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));
    const all = [
      catalog.sports,
      catalog.competitions,
      catalog.participants,
      catalog.events,
      catalog.markets,
      catalog.selections,
      catalog.standings,
      catalog.raceRunners,
    ];
    for (const rows of all) expect(ids(rows).size).toBe(rows.length);

    const sports = ids(catalog.sports);
    const comps = ids(catalog.competitions);
    const parts = ids(catalog.participants);
    const events = ids(catalog.events);
    const markets = ids(catalog.markets);
    expect(catalog.competitions.every((r) => sports.has(r.sportId))).toBe(true);
    expect(catalog.participants.every((r) => sports.has(r.sportId))).toBe(true);
    expect(catalog.events.every((r) => comps.has(r.competitionId))).toBe(true);
    expect(
      catalog.eventParticipants.every((r) => events.has(r.eventId) && parts.has(r.participantId)),
    ).toBe(true);
    expect(catalog.markets.every((r) => events.has(r.eventId))).toBe(true);
    expect(catalog.selections.every((r) => markets.has(r.marketId))).toBe(true);
    expect(
      catalog.standings.every((r) => comps.has(r.competitionId) && parts.has(r.participantId)),
    ).toBe(true);
    expect(
      catalog.raceRunners.every(
        (r) =>
          events.has(r.eventId) &&
          parts.has(r.horseId) &&
          parts.has(r.jockeyId) &&
          parts.has(r.trainerId),
      ),
    ).toBe(true);
  });

  it("cobre os sete esportes, com eventos encerrados, ao vivo e futuros", () => {
    expect(catalog.sports.map((s) => s.slug)).toEqual([
      "futebol",
      "basquete",
      "tenis",
      "mma",
      "volei",
      "esports",
      "turfe",
    ]);
    const statuses = new Set(catalog.events.map((e) => e.status));
    expect(statuses).toEqual(new Set(["FINISHED", "LIVE", "SCHEDULED"]));
    for (const sport of catalog.sports) {
      const comps = new Set(
        catalog.competitions.filter((c) => c.sportId === sport.id).map((c) => c.id),
      );
      expect(catalog.events.some((e) => comps.has(e.competitionId))).toBe(true);
    }
  });

  it("encerrado tem placar e nenhum mercado; aberto tem mercados com odds válidas", () => {
    const marketsByEvent = new Map<string, number>();
    for (const m of catalog.markets)
      marketsByEvent.set(m.eventId, (marketsByEvent.get(m.eventId) ?? 0) + 1);
    for (const e of catalog.events) {
      if (e.status === "FINISHED") {
        expect(e.homeScore).not.toBeNull();
        expect(marketsByEvent.has(e.id)).toBe(false);
      } else {
        expect(e.homeScore).toBeNull();
        expect(marketsByEvent.get(e.id) ?? 0).toBeGreaterThan(0);
      }
    }
    for (const s of catalog.selections) {
      expect(Number.isInteger(s.oddMilli)).toBe(true);
      expect(s.oddMilli).toBeGreaterThanOrEqual(MIN_ODD_MILLI);
      expect(s.oddMilli).toBeLessThanOrEqual(MAX_ODD_MILLI);
    }
    const codes = new Set(catalog.selections.map((s) => `${s.marketId}|${s.code}`));
    expect(codes.size).toBe(catalog.selections.length); // @@unique([marketId, code])
  });

  it("classificação fecha: vitórias = derrotas e pontos coerentes", () => {
    const byComp = Map.groupBy(catalog.standings, (s) => s.competitionId);
    expect(byComp.size).toBe(3); // Liga A, Liga B, basquete
    for (const rows of byComp.values()) {
      const sum = (k: "won" | "lost" | "drawn" | "scoredFor" | "scoredAgainst") =>
        rows.reduce((t, r) => t + r[k], 0);
      expect(sum("won")).toBe(sum("lost"));
      expect(sum("drawn") % 2).toBe(0);
      expect(sum("scoredFor")).toBe(sum("scoredAgainst"));
      expect(rows.map((r) => r.position)).toEqual(rows.map((_, i) => i + 1));
      for (let i = 1; i < rows.length; i++)
        expect(rows[i - 1]!.points).toBeGreaterThanOrEqual(rows[i]!.points);
      for (const r of rows) expect(r.played).toBe(r.won + r.drawn + r.lost);
    }
  });

  it("páreos com 8 a 12 corredores, números e baias sem repetir", () => {
    const races = catalog.events.filter((e) => e.kind === "RACE");
    expect(races).toHaveLength(12);
    for (const race of races) {
      const runners = catalog.raceRunners.filter((r) => r.eventId === race.id);
      expect(runners.length).toBeGreaterThanOrEqual(8);
      expect(runners.length).toBeLessThanOrEqual(12);
      expect(new Set(runners.map((r) => r.draw)).size).toBe(runners.length);
      expect(new Set(runners.map((r) => r.horseId)).size).toBe(runners.length);
      expect(runners.every((r) => r.weightGrams >= 52000 && r.weightGrams <= 60000)).toBe(true);
    }
  });

  it("nomes de participantes sem repetição dentro do esporte", () => {
    const keys = catalog.participants.map((p) => `${p.sportId}|${p.name}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
