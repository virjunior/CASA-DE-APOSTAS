import { describe, expect, it } from "vitest";
import { createRng } from "./rng";

describe("createRng (determinístico)", () => {
  it("mesma semente, mesma sequência", () => {
    const a = createRng(42);
    const b = createRng(42);
    const xs = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(xs);
  });
  it("sementes diferentes divergem", () => {
    expect(createRng(1).next()).not.toBe(createRng(2).next());
  });
  it("next em [0, 1); int dentro dos limites; pick e shuffle não perdem itens", () => {
    const r = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      const n = r.int(3, 9);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(9);
    }
    expect(["a", "b"]).toContain(r.pick(["a", "b"]));
    expect(r.shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
  it("poisson tem média próxima de λ", () => {
    const r = createRng(3);
    const n = 20000;
    let s = 0;
    for (let i = 0; i < n; i++) s += r.poisson(1.4);
    expect(s / n).toBeCloseTo(1.4, 1);
  });
});
