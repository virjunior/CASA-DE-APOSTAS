import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import { contrastPairs, palette, type ThemeName } from "./palette";

const css = readFileSync(join(__dirname, "..", "app", "globals.css"), "utf8");

/** Lê as variáveis --crava-* de um bloco do globals.css (`:root` = claro, `.dark` = escuro). */
function cssVars(selector: ":root" | ".dark") {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--crava-([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [
      m[1],
      m[2]!.toUpperCase(),
    ]),
  );
}

describe.each<[ThemeName, ":root" | ".dark"]>([
  ["light", ":root"],
  ["dark", ".dark"],
])("tema %s", (theme, selector) => {
  it("globals.css usa exatamente as cores de palette.ts", () => {
    const expected = Object.fromEntries(
      Object.entries(palette[theme]).map(([k, v]) => [k, v.toUpperCase()]),
    );
    expect(cssVars(selector)).toEqual(expected);
  });

  it.each(contrastPairs)("$fg sobre $bg ≥ $min:1", ({ fg, bg, min }) => {
    expect(contrastRatio(palette[theme][fg], palette[theme][bg])).toBeGreaterThanOrEqual(min);
  });
});
