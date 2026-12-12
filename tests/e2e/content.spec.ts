import { expect, test } from "@playwright/test";
import { expectNoAxeViolations } from "./helpers";

test.describe("conteúdo", () => {
  test("calculadora de odds converte, calcula retorno e margem", async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Como funcionam as odds" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Como funcionam as odds" }),
    ).toBeVisible();

    await page.getByRole("textbox", { name: "Odd decimal" }).fill("1,5");
    await page.getByRole("textbox", { name: "Aposta (créditos)" }).fill("3,33");
    await expect(page.getByTestId("calc-fractional")).toHaveText("1/2");
    await expect(page.getByTestId("calc-american")).toHaveText("−200");
    await expect(page.getByTestId("calc-implied")).toHaveText("66,7%");
    await expect(page.getByTestId("calc-return")).toHaveText("4,99");
    await expect(page.getByTestId("calc-profit")).toHaveText("1,66");

    await page.getByRole("textbox", { name: "Odd decimal" }).fill("abc");
    await expect(page.getByText(/Digite uma odd decimal/)).toBeVisible();
    await expect(page.getByTestId("calc-return")).toHaveText("—");

    // Mercado de duas saídas: empate vazio.
    await page.getByRole("textbox", { name: "Casa" }).fill("1,909");
    await page.getByRole("textbox", { name: "Empate" }).fill("");
    await page.getByRole("textbox", { name: "Fora" }).fill("1,909");
    await expect(page.getByTestId("calc-margin")).toHaveText("4,8%");
    await expect(page.getByTestId("calc-fair-0")).toHaveText("2,00");
    await expectNoAxeViolations(page);
  });

  test("liga mostra a tabela e o jogo mostra forma e confronto", async ({ page }) => {
    await page.goto("/esportes/futebol/liga-a");
    const table = page.getByRole("table", { name: "Classificação: Liga Nacional A" });
    await expect(table.getByRole("row")).toHaveCount(21); // cabeçalho + 20 times
    await expect(table.getByRole("row").nth(1).getByRole("cell").first()).toHaveText("1");
    await expectNoAxeViolations(page);

    await page.locator("section[aria-labelledby=next] a[href^='/evento/']").first().click();
    await expect(page).toHaveURL(/\/evento\//);
    const stats = page.getByRole("region", { name: "Estatísticas" });
    // A página do evento faz streaming; com 4 workers em paralelo pode passar de 5 s.
    await expect(stats.getByText("Forma (últimos 5)")).toBeVisible({ timeout: 20_000 });
    await expect(stats.getByRole("list", { name: /^Últimos jogos de / }).first()).toBeVisible();
    await expect(stats.getByText("Confronto direto")).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
