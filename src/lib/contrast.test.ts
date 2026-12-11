import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";

describe("contrastRatio (WCAG 2.x)", () => {
  it("preto contra branco é 21:1", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 2);
  });
  it("mesma cor é 1:1 e a ordem não importa", () => {
    expect(contrastRatio("#C6FF3D", "#C6FF3D")).toBe(1);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(
      contrastRatio("#FFFFFF", "#777777"),
      10,
    );
  });
  it("cinza #777 contra branco fica logo abaixo de 4,5 (valor de referência 4,48)", () => {
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });
  it("recusa hex inválido", () => {
    expect(() => contrastRatio("#FFF", "#000000")).toThrow();
  });
});
