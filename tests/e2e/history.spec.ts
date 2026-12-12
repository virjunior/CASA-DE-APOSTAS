import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations, signUp, upcomingRows } from "./helpers";

async function placeSingle(page: Page, stake: string) {
  await page.goto("/esportes/futebol");
  const odd = upcomingRows(page)
    .first()
    .getByRole("button", { name: /, Resultado final/ })
    .first();
  await odd.click();
  const sheetButton = page.getByRole("button", { name: /^Bilhete ·/ });
  const slip = (await sheetButton.isVisible())
    ? (await sheetButton.click(), page.getByRole("dialog"))
    : page.getByRole("complementary", { name: "Bilhete de apostas" });
  await slip.getByLabel(/^Valor em/).fill(stake);
  await slip.getByRole("button", { name: `Apostar ${stake},00` }).click();
  await expect(slip.getByText("Aposta feita")).toBeVisible({ timeout: 20_000 });
  return slip;
}

test.describe("minhas apostas e extrato", () => {
  test("sem conta, pede para entrar", async ({ page }) => {
    await page.goto("/apostas");
    await expect(
      page.getByText("Entre para ver suas apostas", { exact: true }).first(),
    ).toBeVisible();
    await page.goto("/extrato");
    await expect(page.getByText("Entre para ver o extrato", { exact: true }).first()).toBeVisible();
  });

  test("aposta aparece em aberto, e o extrato mostra o débito", async ({ page }) => {
    await signUp(page, "hist");
    const slip = await placeSingle(page, "15");
    // Espera o saldo novo (a ação recarrega a página por baixo) antes de navegar.
    await expect(page.getByTestId("balance")).toHaveText("985,00 créditos", { timeout: 20_000 });
    await slip.getByRole("link", { name: "Minhas apostas" }).click();

    await expect(page).toHaveURL(/\/apostas$/, { timeout: 15_000 });
    const card = page.getByTestId("bet-card");
    await expect(card).toHaveCount(1);
    await expect(card.getByTestId("bet-status")).toHaveText("Em aberto");
    await expect(card).toContainText("Simples");
    await expect(card).toContainText("15,00");

    // Filtro: nada resolvido ainda.
    await page.getByRole("link", { name: "Resolvidas" }).click();
    await expect(page).toHaveURL(/situacao=resolvidas/);
    await expect(page.getByText("Nenhuma aposta aqui")).toBeVisible();

    await page
      .getByRole("navigation", { name: "Sua conta" })
      .getByRole("link", { name: "Extrato" })
      .click();
    await expect(page).toHaveURL(/\/extrato$/);
    const amounts = page.getByTestId("ledger-amount");
    await expect(amounts).toHaveCount(2);
    await expect(amounts.first()).toContainText("− 15,00");
    await expect(amounts.last()).toContainText("+ 1.000,00");

    await page.getByRole("link", { name: "Apostas", exact: true }).first().click();
    await expect(page).toHaveURL(/\/apostas/);
  });

  for (const path of ["/apostas", "/extrato"]) {
    test(`${path} sem violações de acessibilidade`, async ({ page }) => {
      await signUp(page, "histaxe");
      await placeSingle(page, "10");
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }
});
