import { describe, expect, it } from "vitest";
import { elapsedMinute, eventStatusAt } from "./status";

const start = new Date("2026-12-11T20:00:00Z");
const at = (min: number) => new Date(start.getTime() + min * 60_000);

describe("eventStatusAt", () => {
  const ev = { startsAt: start, status: "SCHEDULED" as const, sportSlug: "futebol" };

  it("antes do início é futuro", () => {
    expect(eventStatusAt(ev, at(-1))).toBe("SCHEDULED");
  });
  it("durante a duração do esporte está ao vivo", () => {
    expect(eventStatusAt(ev, at(0))).toBe("LIVE");
    expect(eventStatusAt(ev, at(114))).toBe("LIVE");
  });
  it("depois da duração está encerrado", () => {
    expect(eventStatusAt(ev, at(115))).toBe("FINISHED");
  });
  it("cada esporte tem sua duração", () => {
    expect(eventStatusAt({ ...ev, sportSlug: "turfe" }, at(3))).toBe("FINISHED");
    expect(eventStatusAt({ ...ev, sportSlug: "basquete" }, at(130))).toBe("LIVE");
  });
  it("cancelado continua cancelado", () => {
    expect(eventStatusAt({ ...ev, status: "CANCELLED" }, at(10))).toBe("CANCELLED");
  });
});

describe("elapsedMinute", () => {
  it("conta a partir de 1", () => {
    expect(elapsedMinute(start, at(0))).toBe(1);
    expect(elapsedMinute(start, at(44.9))).toBe(45);
  });
});
