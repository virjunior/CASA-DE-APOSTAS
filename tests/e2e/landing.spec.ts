import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers";

test.describe("landing", () => {
  test("abertura roda uma vez por sessão e some sozinha", async ({ page, isMobile }) => {
    test.skip(isMobile, "a abertura só roda em tela larga com mouse");
    // Olha logo no início: a abertura dura ~2 s e o evento load pode chegar depois disso.
    await page.goto("/", { waitUntil: "commit" });
    const overlay = page.locator(".intro-overlay");
    // Na primeira visita a abertura cobre a tela e sai em menos de 3 s.
    await expect(page.locator("html")).toHaveAttribute("data-intro", "1");
    await expect(page.locator("html")).not.toHaveAttribute("data-intro", /./, { timeout: 4_000 });
    await expect(overlay).toBeHidden();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.reload();
    await expect(page.locator("html")).not.toHaveAttribute("data-intro", /./);
  });

  test("com reduced-motion: sem abertura, sem 3D, sem scroll suave", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-intro", /./);
    await expect(page.locator(".intro-overlay")).toBeHidden();
    await page.waitForTimeout(1500);
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator("html.lenis")).toHaveCount(0);
    await context.close();
  });

  test("quadro de jogos leva ao evento", async ({ page }) => {
    await page.goto("/");
    const board = page.locator("section[aria-labelledby=agora]");
    await board.locator("a[href^='/evento/']").first().click();
    await expect(page).toHaveURL(/\/evento\//);
  });
});
