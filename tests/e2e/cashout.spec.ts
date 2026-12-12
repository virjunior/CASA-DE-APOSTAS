import { expect, test } from "@playwright/test";
import { expectNoAxeViolations, signUp, upcomingRows } from "./helpers";

test("cash out: encerra metade, depois o resto, e o saldo volta", async ({ page }) => {
  test.setTimeout(90_000); // cadastro + aposta + dois encerramentos, cada um recarregando a página
  await signUp(page, "cash");
  await page.goto("/esportes/futebol");
  await upcomingRows(page)
    .first()
    .getByRole("button", { name: /, Resultado final/ })
    .first()
    .click();
  const sheetButton = page.getByRole("button", { name: /^Bilhete ·/ });
  const slip = (await sheetButton.isVisible())
    ? (await sheetButton.click(), page.getByRole("dialog"))
    : page.getByRole("complementary", { name: "Bilhete de apostas" });
  await slip.getByLabel(/^Valor em/).fill("20");
  await slip.getByRole("button", { name: "Apostar 20,00" }).click();
  await expect(slip.getByText("Aposta feita")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("balance").first()).toHaveText("980,00 créditos", {
    timeout: 15_000,
  });

  await page.goto("/apostas");
  const card = page.getByTestId("bet-card").first();
  // Jogo que não começou: a odd não mudou, então encerrar vale o apostado menos a margem de 6% (2000 × 10000 / 10600).
  await expect(card.getByTestId("cashout-value")).toHaveText("18,86");
  await expectNoAxeViolations(page);

  await card.getByRole("button", { name: /Encerrar aposta/ }).click();
  await card.getByText("50%", { exact: true }).click();
  await card.getByRole("button", { name: "Encerrar por 9,43" }).click();
  await expect(card.getByTestId("bet-status")).toHaveText(/Encerrada em parte/i, {
    timeout: 15_000,
  });
  await expect(card.getByTestId("bet-cashed")).toHaveText("9,43");
  await expect(page.getByTestId("balance").first()).toHaveText("989,43 créditos", {
    timeout: 15_000,
  });

  await card.getByRole("button", { name: /Encerrar aposta/ }).click();
  await card.getByText("Tudo", { exact: true }).click();
  await card.getByRole("button", { name: "Encerrar por 9,43" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: /Encerrado:|mudou|indisponível|Não deu/ }),
  ).toHaveText(/Encerrado: 9,43/, { timeout: 30_000 });
  await expect(page.getByTestId("balance").first()).toHaveText("998,86 créditos", {
    timeout: 30_000,
  });
  await page.goto("/extrato");
  await expect(page.getByTestId("ledger-entry").filter({ hasText: "Cash out" })).toHaveCount(2, {
    timeout: 15_000,
  });
});
