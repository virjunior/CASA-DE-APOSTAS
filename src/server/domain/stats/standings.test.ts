import { describe, expect, it } from "vitest";
import {
  BASKETBALL_POINTS,
  FOOTBALL_POINTS,
  headToHead,
  recentForm,
  standings,
  type MatchResult,
} from "./standings";

const teams = [
  { id: "a", name: "Alfa" },
  { id: "b", name: "Beta" },
  { id: "c", name: "Gama" },
];
const day = (d: number) => new Date(Date.UTC(2026, 11, d));
const m = (homeId: string, awayId: string, home: number, away: number, d: number): MatchResult => ({
  homeId,
  awayId,
  home,
  away,
  startsAt: day(d),
});

describe("standings", () => {
  it("futebol: 3/1/0, saldo e gols", () => {
    const t = standings(
      teams,
      [m("a", "b", 2, 0, 1), m("b", "c", 1, 1, 2), m("c", "a", 0, 3, 3)],
      FOOTBALL_POINTS,
    );
    expect(t.map((r) => r.teamId)).toEqual(["a", "b", "c"]);
    expect(t[0]).toMatchObject({
      position: 1,
      played: 2,
      won: 2,
      drawn: 0,
      lost: 0,
      scoredFor: 5,
      scoredAgainst: 0,
      points: 6,
    });
    // Beta e Gama empatam em 1 ponto e 0 vitórias; Beta tem saldo −2 e Gama −3.
    expect(t[1]).toMatchObject({ teamId: "b", points: 1, scoredFor: 1, scoredAgainst: 3 });
    expect(t[2]).toMatchObject({ teamId: "c", points: 1 });
  });

  it("basquete: derrota vale 1 ponto", () => {
    const t = standings(teams.slice(0, 2), [m("a", "b", 90, 80, 1)], BASKETBALL_POINTS);
    expect(t.map((r) => [r.teamId, r.points])).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
  });

  it("empate total cai no nome, e quem não jogou aparece zerado", () => {
    const t = standings(
      [
        { id: "z", name: "Zeta" },
        { id: "y", name: "Ípsilon" },
      ],
      [],
      FOOTBALL_POINTS,
    );
    expect(t.map((r) => r.teamId)).toEqual(["y", "z"]);
    expect(t[0]!.played).toBe(0);
  });

  it("ignora time de fora da lista", () => {
    const t = standings(teams.slice(0, 1), [m("a", "x", 1, 0, 1)], FOOTBALL_POINTS);
    expect(t).toHaveLength(1);
    expect(t[0]!.points).toBe(3);
  });
});

describe("recentForm", () => {
  it("do mais recente para o mais antigo, pelo ponto de vista do time", () => {
    const results = [
      m("a", "b", 2, 0, 1),
      m("b", "a", 1, 1, 2),
      m("c", "a", 2, 1, 3),
      m("b", "c", 0, 0, 4),
    ];
    expect(recentForm("a", results).map((f) => f.result)).toEqual(["D", "E", "V"]);
    expect(recentForm("a", results, 2)).toHaveLength(2);
  });
});

describe("headToHead", () => {
  it("conta pelo lado pedido, não pelo mando", () => {
    const h = headToHead("b", "a", [
      m("a", "b", 2, 0, 1),
      m("b", "a", 3, 1, 5),
      m("a", "b", 1, 1, 9),
      m("a", "c", 5, 0, 2),
    ]);
    expect(h).toMatchObject({ winsA: 1, draws: 1, winsB: 1 });
    expect(h.matches.map((x) => x.startsAt.getUTCDate())).toEqual([9, 5, 1]);
  });
});
