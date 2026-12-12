import { expect, test } from "@playwright/test";
import { expectNoAxeViolations, signUp } from "./helpers";

test.describe("cassino", () => {
  test("sem conta, a roleta pede para entrar", async ({ page }) => {
    await page.goto("/cassino");
    await page.getByRole("link", { name: /Roleta/ }).click();
    await expect(page).toHaveURL(/\/cassino\/roleta$/);
    await expect(page.getByRole("main").getByText("Entre para jogar")).toBeVisible();
  });

  test("gira a roleta, mexe no saldo e mostra o sorteio verificável", async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signUp(page, "roleta");
    await page.goto("/cassino/roleta");

    await page.getByTestId("bet-red").click();
    await page.getByTestId("bet-straight:0").click(); // o selo da ficha no zero encosta na borda direita
    await expect(page.getByTestId("table-total")).toHaveText("10,00");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByTestId("spin").click();

    const result = page.getByTestId("spin-result");
    await expect(result).toContainText(/Você ganhou|Não foi desta vez/, { timeout: 20_000 });
    await expect(result).toContainText("Rodada 0.");
    await expect(page.getByTestId("balance")).toHaveText(
      /^(990,00|1\.000,00|1\.170,00) créditos$/,
      {
        timeout: 20_000,
      },
    );
    await expect(page.getByRole("list", { name: "Seus últimos números" })).toBeVisible();

    await page.getByText("Sorteio verificável").click();
    await page.getByRole("button", { name: "Trocar sementes" }).click();
    await expect(page.getByTestId("previous-seed")).toContainText("Par anterior", {
      timeout: 20_000,
    });

    await expectNoAxeViolations(page);

    await page.goto("/extrato");
    await expect(page.getByText("Aposta no cassino").first()).toBeVisible();
  });
});

test.describe("blackjack", () => {
  test("joga uma mão até o fim, mexe no saldo e esconde a carta da banca", async ({ page }) => {
    test.slow();
    await signUp(page, "blackjack");
    await page.goto("/cassino");
    await page.getByRole("link", { name: /Blackjack/ }).click();
    await expect(page).toHaveURL(/\/cassino\/blackjack$/);

    await page.getByRole("radio", { name: "10,00", exact: true }).click();
    await page.getByTestId("bj-deal").click();
    const status = page.getByTestId("bj-status");
    await expect(status).toContainText(/Você tem|Blackjack|Empate|Perdeu|Ganhou/, {
      timeout: 20_000,
    });

    if (await page.getByTestId("bj-stand").isVisible()) {
      await expect(page.getByRole("img", { name: "Carta virada da banca" })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page);
      // A mão aberta continua depois de recarregar.
      await page.reload();
      await page.getByTestId("bj-stand").click();
    }

    await expect(page.getByTestId("bj-outcome")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("img", { name: "Carta virada da banca" })).toHaveCount(0);
    await expect(page.getByTestId("balance")).toHaveText(
      /^(990,00|1\.000,00|1\.010,00|1\.015,00) créditos$/,
      { timeout: 20_000 },
    );
    await expect(page.getByTestId("bj-deal")).toHaveText("Nova mão");
    // Fim da mão: a fileira de apostas e o botão também cabem no celular.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page);
  });
});
