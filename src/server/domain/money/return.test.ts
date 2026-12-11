import { describe, expect, it } from "vitest";
import { potentialReturnCents } from "./return";

describe("potentialReturnCents", () => {
  it("multiplica stake (centavos) pela odd (milésimos) e arredonda para baixo", () => {
    expect(potentialReturnCents(1000, 2150)).toBe(2150); // 10,00 × 2.150 = 21,50
    expect(potentialReturnCents(333, 1909)).toBe(635); // 635,697 → 635
  });

  it("odd 1.000 devolve a própria stake", () => {
    expect(potentialReturnCents(12345, 1000)).toBe(12345);
  });

  it("não perde precisão em valores grandes", () => {
    expect(potentialReturnCents(100_000_00, 1_000_000)).toBe(100_000_000_00); // R$ 100 mil × 1000.000 = R$ 100 mi
  });

  it("recusa stake não inteira, negativa ou zero", () => {
    expect(() => potentialReturnCents(10.5, 2000)).toThrow();
    expect(() => potentialReturnCents(-1, 2000)).toThrow();
    expect(() => potentialReturnCents(0, 2000)).toThrow();
  });

  it("recusa odd não inteira ou abaixo de 1.000", () => {
    expect(() => potentialReturnCents(100, 2150.5)).toThrow();
    expect(() => potentialReturnCents(100, 999)).toThrow();
  });
});
