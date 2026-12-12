import { describe, expect, it } from "vitest";
import { pickFeatured, type FeaturedCandidate } from "./featured";

const ev = (
  id: string,
  sport: string,
  opts: Partial<Omit<FeaturedCandidate, "id" | "sport">> = {},
): FeaturedCandidate => ({
  id,
  sport: { slug: sport },
  kind: "MATCH",
  status: "SCHEDULED",
  startsAt: new Date("2026-12-12T12:00:00Z"),
  home: { id: `${id}-h` },
  away: { id: `${id}-a` },
  mainMarket: { status: "OPEN" },
  ...opts,
});

describe("pickFeatured", () => {
  it("põe os jogos ao vivo na frente", () => {
    const out = pickFeatured([ev("a", "futebol"), ev("b", "futebol", { status: "LIVE" })], 6);
    expect(out.map((e) => e.id)).toEqual(["b", "a"]);
  });

  it("alterna os esportes para a faixa não ficar só com um", () => {
    const out = pickFeatured(
      [ev("f1", "futebol"), ev("f2", "futebol"), ev("f3", "futebol"), ev("b1", "basquete")],
      3,
    );
    expect(out.map((e) => e.id)).toEqual(["f1", "b1", "f2"]);
  });

  it("deixa de fora páreo, jogo sem mercado, mercado fechado e encerrado", () => {
    const out = pickFeatured(
      [
        ev("race", "turfe", { kind: "RACE", home: null, away: null }),
        ev("sem", "futebol", { mainMarket: null }),
        ev("fechado", "futebol", { mainMarket: { status: "SETTLED" } }),
        ev("fim", "futebol", { status: "FINISHED" }),
        ev("ok", "futebol"),
      ],
      6,
    );
    expect(out.map((e) => e.id)).toEqual(["ok"]);
  });

  it("mantém ao vivo com mercado suspenso (volta a abrir em segundos)", () => {
    const out = pickFeatured(
      [ev("v", "futebol", { status: "LIVE", mainMarket: { status: "SUSPENDED" } })],
      6,
    );
    expect(out).toHaveLength(1);
  });

  it("não repete evento que veio em duas listas", () => {
    const out = pickFeatured([ev("a", "futebol"), ev("a", "futebol"), ev("b", "tenis")], 6);
    expect(out.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("respeita o limite", () => {
    const many = Array.from({ length: 10 }, (_, i) => ev(`e${i}`, i % 2 ? "futebol" : "tenis"));
    expect(pickFeatured(many, 4)).toHaveLength(4);
  });
});
