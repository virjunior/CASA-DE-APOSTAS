import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations, signUp, upcomingRows } from "./helpers";

async function openSlip(page: Page) {
  const sheetButton = page.getByRole("button", { name: /^Bilhete ·/ });
  if (await sheetButton.isVisible()) {
    await sheetButton.click();
    return page.getByRole("dialog");
  }
  return page.getByRole("complementary", { name: "Bilhete de apostas" });
}

/** O cartão do mercado: a última `section` com o título (a de fora agrupa todos os mercados). */
const market = (page: Page, title: string) =>
  page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) })
    .last();

test("criar aposta: duas seleções do mesmo jogo viram uma odd só", async ({ page }) => {
  test.setTimeout(90_000);
  await signUp(page, "builder");
  await page.goto("/esportes/futebol");
  const href = await upcomingRows(page)
    .first()
    .locator('a[href^="/evento/"]')
    .first()
    .getAttribute("href");
  await page.goto(href!);
  await expect(page).toHaveTitle(/Crava Bet/);

  for (const title of ["Resultado final", "Ambos marcam"]) {
    const odd = market(page, title).getByRole("button").first();
    await odd.click();
    await expect(odd).toHaveAttribute("aria-pressed", "true");
  }
  await expect(market(page, "Placar exato")).toBeVisible();
  await expect(market(page, "Jogador marca")).toBeVisible();

  const slip = await openSlip(page);
  await slip.getByRole("radio", { name: "Criar aposta" }).click();
  await expect(slip.getByTestId("builder-odd")).not.toHaveText("—", { timeout: 15_000 });
  await slip.getByLabel("Valor", { exact: true }).fill("10");
  await expect(slip.getByTestId("slip-return")).not.toHaveText("—");
  await expectNoAxeViolations(page);

  await slip.getByRole("button", { name: "Apostar 10,00" }).click();
  await expect(slip.getByText("Aposta feita")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("balance")).toHaveText("990,00 créditos", { timeout: 20_000 });

  await page.goto("/apostas");
  await expect(page.getByText("Criar aposta · 2 seleções").first()).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByTestId("bet-builder-odd").first()).toBeVisible();
});
