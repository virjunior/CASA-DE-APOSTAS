import { describe, expect, it } from "vitest";
import { MAX_ODD_MILLI, MIN_ODD_MILLI } from "@/server/domain/odds/margin";
import type { SportSlug } from "@/server/domain/events/status";
import { buildCatalog } from "./catalog";
import {
  localDay,
  localDayStart,
  rollDay,
  rollDays,
  rollsCompetition,
  type RollCompetition,
  type RollRacing,
} from "./roll";

const now = new Date("2026-12-12T15:20:00Z"); // sábado, 12h20 em Brasília
const c = buildCatalog({ seed: 42, now });
const sportOf = new Map(c.sports.map((s) => [s.id, s.slug as SportSlug]));
const byKind = (kind: string) =>
  c.participants.filter((p) => p.kind === kind && p.sportId === "sp_turfe");
const racing: RollRacing = {
  horses: byKind("HORSE"),
  jockeys: byKind("JOCKEY"),
  trainers: byKind("TRAINER"),
};
const comps: RollCompetition[] = c.competitions.map((co) => {
  const evIds = new Set(c.events.filter((e) => e.competitionId === co.id).map((e) => e.id));
  const ids = new Set(
    c.eventParticipants
      .filter((ep) => evIds.has(ep.eventId) && ep.role !== "RUNNER")
      .map((ep) => ep.participantId),
  );
  return {
    id: co.id,
    slug: co.slug,
    sportSlug: sportOf.get(co.sportId)!,
    pool: c.participants.filter((p) => ids.has(p.id)),
  };
});
const roll = (comp: RollCompetition, day: string, at = now) =>
  rollDay({ comp, day, now: at, marginBps: 600, raceMarginBps: 1500, racing });
const comp = (slug: string) => comps.find((x) => x.slug === slug)!;

describe("dias locais", () => {
  it("o dia vira à meia-noite de Brasília, não à de Greenwich", () => {
    expect(localDay(new Date("2026-12-13T02:59:00Z"))).toBe("2026-12-12");
    expect(localDay(new Date("2026-12-13T03:00:00Z"))).toBe("2026-12-13");
    expect(new Date(localDayStart("2026-12-13")).toISOString()).toBe("2026-12-13T03:00:00.000Z");
  });

  it("hoje e mais N dias", () => {
    expect(rollDays(now, 2)).toEqual(["2026-12-12", "2026-12-13", "2026-12-14"]);
  });
});

describe("rollDay", () => {
  it("toda competição do seed rola", () => {
    for (const co of comps) expect(rollsCompetition(co.slug), co.slug).toBe(true);
  });

  it("é determinístico, e o horário de agora só tira os jogos que já passaram", () => {
    const day = "2026-12-14";
    const a = roll(comp("liga-a"), day);
    expect(roll(comp("liga-a"), day)).toEqual(a);
    const later = roll(comp("liga-a"), day, new Date(localDayStart(day) + 17 * 3_600_000));
    expect(later.events).toHaveLength(2);
    expect(later.events).toEqual(a.events.slice(1));
  });

  it("ninguém joga duas vezes no dia, e os ids não repetem entre dias", () => {
    const ids = new Set<string>();
    for (const day of rollDays(now, 7))
      for (const co of comps) {
        const r = roll(co, day);
        const players = r.eventParticipants
          .filter((ep) => ep.role !== "RUNNER")
          .map((ep) => ep.participantId);
        expect(new Set(players).size).toBe(players.length);
        for (const row of [...r.events, ...r.markets, ...r.selections, ...r.raceRunners]) {
          expect(ids.has(row.id), row.id).toBe(false);
          ids.add(row.id);
        }
      }
  });

  it("chaves estrangeiras válidas, odds dentro dos limites, nada no passado", () => {
    for (const co of comps) {
      const r = roll(co, co.sportSlug === "mma" ? "2026-12-19" : "2026-12-13");
      const ev = new Set(r.events.map((e) => e.id));
      const mk = new Set(r.markets.map((m) => m.id));
      expect(r.events.length, co.slug).toBeGreaterThan(0);
      for (const e of r.events) expect(e.startsAt.getTime()).toBeGreaterThan(now.getTime());
      for (const m of r.markets) expect(ev.has(m.eventId)).toBe(true);
      for (const ep of r.eventParticipants) expect(ev.has(ep.eventId)).toBe(true);
      for (const s of r.selections) {
        expect(mk.has(s.marketId)).toBe(true);
        expect(s.oddMilli).toBeGreaterThanOrEqual(MIN_ODD_MILLI);
        expect(s.oddMilli).toBeLessThanOrEqual(MAX_ODD_MILLI);
      }
      for (const e of r.events) expect(r.markets.some((m) => m.eventId === e.id)).toBe(true);
    }
  });

  it("MMA só no sábado, com o card inteiro", () => {
    expect(roll(comp("noite-de-combate-7"), "2026-12-19").events).toHaveLength(10);
    expect(roll(comp("noite-de-combate-7"), "2026-12-18").events).toHaveLength(0);
  });

  it("páreos com corredores, jóquei e mercados de turfe", () => {
    const r = roll(comp("hipodromo-vale-dourado"), "2026-12-13");
    expect(r.events).toHaveLength(6);
    for (const e of r.events) {
      expect(e.kind).toBe("RACE");
      const runners = r.raceRunners.filter((x) => x.eventId === e.id);
      expect(runners.length).toBeGreaterThanOrEqual(8);
      expect(new Set(runners.map((x) => x.horseId)).size).toBe(runners.length);
      expect(r.markets.filter((m) => m.eventId === e.id).map((m) => m.type)).toEqual([
        "RACE_WIN",
        "RACE_PLACE",
        "RACE_EXACTA",
        "RACE_TRIFECTA",
      ]);
    }
  });

  it("competição fora da grade não gera nada", () => {
    expect(roll({ ...comp("liga-a"), slug: "liga-real-do-provider" }, "2026-12-13").events).toEqual(
      [],
    );
  });
});
