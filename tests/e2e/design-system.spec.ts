import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.describe("design system", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/design-system");
  });

  for (const theme of ["escuro", "claro"] as const) {
    test(`sem violações de acessibilidade (axe, WCAG AA) no tema ${theme}`, async ({ page }) => {
      if (theme === "claro") {
        await page.getByRole("button", { name: "Mudar para o tema claro" }).click();
        await expect(page.locator("html")).not.toHaveClass(/dark/);
      } else {
        await expect(page.locator("html")).toHaveClass(/dark/);
      }
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }

  test("tema escolhido sobrevive ao recarregar", async ({ page }) => {
    await page.getByRole("button", { name: "Mudar para o tema claro" }).click();
    await page.reload();
    await expect(page.getByRole("button", { name: "Mudar para o tema escuro" })).toBeVisible();
  });

  test("mudança de odd vem com seta e texto, não só cor", async ({ page }) => {
    const market = page.getByRole("group", { name: "Resultado final" });
    await page.getByRole("button", { name: "Mudar as odds" }).click();
    await expect(market.getByRole("button", { name: /subiu de/ }).first()).toContainText("▲");
    await expect(market.getByRole("button", { name: /caiu de/ }).first()).toContainText("▼");
  });

  test("odd escolhe e desfaz pelo teclado; mercado suspenso bloqueia", async ({ page }) => {
    const empate = page.getByRole("button", { name: /^Empate \d/ });
    await empate.focus();
    await page.keyboard.press("Enter");
    await expect(empate).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Space");
    await expect(empate).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("switch", { name: "Suspender mercado" }).click();
    await expect(page.getByRole("button", { name: /^Empate.*mercado suspenso/ })).toBeDisabled();
  });

  test("sem rolagem horizontal", async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
  });
});
