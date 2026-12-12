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

test.describe("jogo responsável", () => {
  test("limite de perda bloqueia a aposta e vira notificação", async ({ page }) => {
    // O mais longo do arquivo (cadastro, 4 telas, 2 varreduras do axe). Com 4 workers o servidor único enfileira os
    // renders (/esportes/futebol custa ~0,55 s de CPU cada) e o teste passava dos 30 s. Sozinho: 19 s.
    test.slow();
    await signUp(page, "limite");
    await page.goto("/jogo-responsavel");
    await page.getByRole("textbox", { name: /Limite de perda/ }).fill("20");
    await page.getByRole("button", { name: "Salvar limites" }).click();
    await expect(page.getByTestId("limits-status")).toHaveText("Salvo. Os limites já valem.");
    await expectNoAxeViolations(page);

    await page.goto("/esportes/futebol");
    const odd = upcomingRows(page)
      .first()
      .getByRole("button", { name: /, Resultado final/ })
      .first();
    await odd.click();
    await expect(odd).toHaveAttribute("aria-pressed", "true");
    const slip = await openSlip(page);
    await slip.getByLabel(/^Valor em/).fill("25");
    await slip.getByRole("button", { name: "Apostar 25,00" }).click();
    await expect(slip.getByRole("alert")).toContainText("limite de perda", { timeout: 20_000 });
    await expect(slip.getByRole("link", { name: "Ver meus limites" })).toBeVisible();
    await expect(page.getByTestId("balance")).toHaveText("1.000,00 créditos");

    await page.goto("/notificacoes");
    await expect(page.getByTestId("notification").first()).toContainText(
      "Limite de perda atingido",
    );
    await expect(page.getByTestId("notification-bell")).toHaveAttribute("aria-label", /1 não lida/);
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Marcar todas como lidas" }).click();
    await expect(page.getByTestId("unread-summary")).toHaveText("Tudo lido");
  });

  test("créditos de demonstração entram no saldo", async ({ page }) => {
    await signUp(page, "credito");
    await page.goto("/extrato");
    await page.getByRole("button", { name: "+ 100,00" }).click();
    await expect(page.getByTestId("deposit-status")).toHaveText("100,00 créditos adicionados.");
    await expect(page.getByTestId("balance")).toHaveText("1.100,00 créditos", { timeout: 20_000 });
  });

  test("autoexclusão tira a pessoa da área de apostas", async ({ page }) => {
    await signUp(page, "exclusao");
    await page.goto("/jogo-responsavel");
    await page.getByRole("button", { name: "Ativar autoexclusão" }).click();
    await expect(page.getByText("Marque a confirmação para continuar.")).toBeVisible();
    await page.getByRole("checkbox", { name: /não pode ser cancelada/ }).check();
    await page.getByRole("button", { name: "Ativar autoexclusão" }).click();
    await expect(page.getByTestId("exclusion-active")).toBeVisible({ timeout: 20_000 });

    await page.goto("/esportes/futebol");
    await expect(page).toHaveURL(/\/jogo-responsavel$/, { timeout: 20_000 });
    await expect(page.getByTestId("exclusion-active")).toBeVisible();
  });
});
