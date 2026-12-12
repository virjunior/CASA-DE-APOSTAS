import { expect, test } from "./fixtures";
import { expectNoAxeViolations, freshIp } from "./helpers";

// Contas demo (D38): entram com um clique e não deixam trancar a conta para os outros visitantes.
// O global-setup cria/restaura as contas antes da rodada.

test.describe("contas demo", () => {
  // Login tem limite de 3 a cada 10 s por IP: cada teste entra de um IP fictício próprio.
  test.beforeEach(async ({ context }) => freshIp(context));

  test("jogador demo entra com um clique; senha e limites ficam travados", async ({ page }) => {
    await page.goto("/entrar");
    await expectNoAxeViolations(page);
    await page.getByTestId("demo-accounts").getByRole("button", { name: "Jogador demo" }).click();
    await expect(page).toHaveURL(/\/esportes/);
    await expect(page.getByTestId("balance")).toBeVisible();

    // Troca de senha direto na API: recusada.
    const res = await page.request.post("/api/auth/change-password", {
      data: { currentPassword: "crava-demo-2026", newPassword: "outra-senha-123" }, // gitleaks:allow (senha fictícia)
    });
    expect(res.status()).toBe(403);

    await page.goto("/jogo-responsavel");
    await page.getByRole("textbox", { name: /Limite de perda/ }).fill("20");
    await page.getByRole("button", { name: "Salvar limites" }).click();
    await expect(page.getByTestId("limits-status")).toHaveText(/Conta de demonstração/);
  });

  test("admin demo vê o painel, não altera nada e não vê e-mail de ninguém", async ({ page }) => {
    await page.goto("/entrar");
    await page
      .getByTestId("demo-accounts")
      .getByRole("button", { name: /Admin demo/ })
      .click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByTestId("admin-demo")).toBeVisible();
    await expectNoAxeViolations(page);

    await page.goto("/admin/usuarios");
    const emails = await page.getByTestId("admin-user-email").allTextContents();
    expect(emails.length).toBeGreaterThan(0);
    for (const e of emails) expect(e.trim()).toMatch(/•••@•••|@crava\.example$/);
  });
});
