import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { expectNoAxeViolations, signUp } from "./helpers";

const makeAdmin = (email: string) =>
  execFileSync("pnpm", ["exec", "tsx", "scripts/make-admin.mts", email], {
    stdio: "pipe",
    shell: true,
  });

test.describe("admin", () => {
  test("conta comum não entra", async ({ page }) => {
    await signUp(page, "naoadmin");
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Área restrita" })).toBeVisible();
    await expect(page.getByTestId("admin-tiles")).toHaveCount(0);
  });

  test("admin ajusta créditos e a ação aparece na auditoria", async ({ page }) => {
    // Cadastro, cinco telas e três varreduras do axe: com a suíte inteira em paralelo, passa dos 30 s padrão.
    test.slow();
    const email = await signUp(page, "admin");
    makeAdmin(email);

    await page.goto("/admin");
    await expect(page.getByTestId("admin-tiles")).toBeVisible();
    await expectNoAxeViolations(page);

    await page.goto(`/admin/usuarios?q=${encodeURIComponent(email)}`);
    const row = page.getByTestId("admin-user").filter({ hasText: email });
    await row.getByRole("button", { name: /Ajustar créditos de/ }).click();
    await row.getByLabel("Valor").fill("50");
    await row.getByLabel("Motivo").fill("teste de ajuste");
    await row.getByRole("button", { name: "Aplicar" }).click();
    await expect(row.getByRole("status")).toHaveText("Saldo agora: 1.050,00.", { timeout: 20_000 });

    await page.goto("/admin/auditoria");
    await expect(page.getByTestId("audit-row").first()).toContainText("Ajustou créditos");
    await expect(page.getByTestId("audit-row").first()).toContainText("teste de ajuste");
    await expectNoAxeViolations(page);

    await page.goto("/admin/eventos");
    await expect(page.getByTestId("admin-event").first()).toBeVisible();
    await page.goto("/admin/risco");
    await expect(page.getByRole("heading", { name: "Risco" })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
