import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations, signUp, upcomingRows } from "./helpers";

/** O bilhete fica na coluna da direita no desktop largo e numa gaveta embaixo nas telas menores. */
async function openSlip(page: Page) {
  const sheetButton = page.getByRole("button", { name: /^Bilhete ·/ });
  if (await sheetButton.isVisible()) {
    await sheetButton.click();
    return page.getByRole("dialog");
  }
  return page.getByRole("complementary", { name: "Bilhete de apostas" });
}

async function pickHomeWins(page: Page, count: number) {
  await page.goto("/esportes/futebol");
  const rows = upcomingRows(page);
  for (let i = 0; i < count; i++) {
    const odd = rows
      .nth(i)
      .getByRole("button", { name: /, Resultado final/ })
      .first();
    await odd.click();
    await expect(odd).toHaveAttribute("aria-pressed", "true");
  }
}

test.describe("bilhete", () => {
  test("sem conta, o bilhete manda entrar", async ({ page }) => {
    await pickHomeWins(page, 1);
    const slip = await openSlip(page);
    await expect(slip.getByTestId("slip-item")).toHaveCount(1);
    await expect(slip.getByRole("link", { name: "Entrar para apostar" })).toBeVisible();
  });

  test("múltipla: aposta, recibo e saldo descontado", async ({ page }) => {
    await signUp(page, "multi");
    await pickHomeWins(page, 2);
    const slip = await openSlip(page);
    await expect(slip.getByTestId("slip-item")).toHaveCount(2);

    await slip.getByRole("radio", { name: "Múltipla" }).click();
    await slip.getByLabel("Valor", { exact: true }).fill("25");
    await expect(slip.getByTestId("slip-stake")).toHaveText("25,00");
    await expect(slip.getByTestId("slip-return")).not.toHaveText("—");

    await slip.getByRole("button", { name: "Apostar 25,00" }).click();
    await expect(slip.getByText("Aposta feita")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("balance")).toHaveText("975,00 créditos", { timeout: 20_000 });
  });

  test("odd mudou: pede para aceitar antes de apostar", async ({ page }) => {
    await signUp(page, "odds");
    await pickHomeWins(page, 1);
    // Finge que a odd vista era menor que a atual, como se ela tivesse subido depois da escolha.
    await page.evaluate(() => {
      const key = "crava:slip:v1";
      const slip = JSON.parse(localStorage.getItem(key) ?? "[]") as { oddMilli: number }[];
      slip[0]!.oddMilli -= 50;
      localStorage.setItem(key, JSON.stringify(slip));
    });
    await page.reload();

    const slip = await openSlip(page);
    await expect(slip.getByText(/agora/)).toBeVisible({ timeout: 15_000 });
    await slip.getByRole("button", { name: "Aceitar odds novas" }).click();
    await expect(slip.getByText(/agora/)).toHaveCount(0);

    await slip.getByLabel(/^Valor em/).fill("10");
    await slip.getByRole("button", { name: "Apostar 10,00" }).click();
    await expect(slip.getByText("Aposta feita")).toBeVisible({ timeout: 20_000 });
  });

  test("bilhete preenchido sem violações de acessibilidade", async ({ page }) => {
    await signUp(page, "slipaxe");
    await pickHomeWins(page, 3);
    const slip = await openSlip(page);
    await slip.getByRole("radio", { name: "Sistema" }).click();
    await expect(slip.getByTestId("slip-item")).toHaveCount(3);
    await expectNoAxeViolations(page);
  });

  test("teclado: setas trocam o tipo de aposta; remover leva o foco adiante", async ({ page }) => {
    await pickHomeWins(page, 2);
    const slip = await openSlip(page);
    const simples = slip.getByRole("radio", { name: "Simples" });
    await simples.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slip.getByRole("radio", { name: "Múltipla" })).toBeFocused();
    await expect(slip.getByRole("radio", { name: "Múltipla" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    // Valor inválido marca o campo e aponta para a explicação.
    const valor = slip.getByLabel("Valor", { exact: true });
    await valor.fill("abc");
    await expect(valor).toHaveAttribute("aria-invalid", "true");

    const removes = slip.getByRole("button", { name: /^Remover / });
    await removes.first().click();
    await expect(removes).toHaveCount(1);
    await expect(removes.first()).toBeFocused();
    await removes.first().click();
    await expect(slip.getByText("Bilhete vazio")).toBeFocused();
  });
});
