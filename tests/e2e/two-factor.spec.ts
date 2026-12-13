import { expect, test, type Page } from "./fixtures";
import { expectNoAxeViolations, freshIp, signUp } from "./helpers";
import { totpNow } from "./totp";

const PASSWORD = "senha-de-teste-123";

async function signOutAndIn(page: Page, email: string) {
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByTestId("balance")).toHaveCount(0);
  await page.goto("/entrar");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/entrar\/verificacao$/);
}

test.describe("login em duas etapas (D47)", () => {
  test("liga com o app, entra com o código, entra com recuperação e desliga", async ({ page }) => {
    test.slow();
    const email = await signUp(page, "2fa");
    await page.goto("/seguranca");
    await expect(page.getByTestId("two-factor-off")).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByLabel("Sua senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Ligar login em duas etapas" }).click();
    await expect(page.getByTestId("totp-qr")).toBeVisible();
    const secret = (await page.getByTestId("totp-key").innerText()).replace(/\s/g, "");
    const codes = await page.getByTestId("backup-codes").getByRole("listitem").allInnerTexts();
    expect(codes).toHaveLength(10);
    await expectNoAxeViolations(page);

    await page.getByLabel("Código que o app mostra agora").fill(totpNow(secret));
    await page.getByRole("button", { name: "Confirmar e ligar" }).click();
    await expect(page.getByTestId("two-factor-status")).toHaveText("Login em duas etapas ligado.");
    await expect(page.getByTestId("two-factor-on")).toBeVisible();

    // Senha certa não basta mais: sem o código, não há sessão.
    await signOutAndIn(page, email);
    await expect(page.getByTestId("balance")).toHaveCount(0);
    await expectNoAxeViolations(page);
    const code = page.getByLabel("Código do app autenticador");
    await code.fill(totpNow(secret) === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByTestId("two-factor-verify").getByRole("alert")).toContainText(
      "Código errado",
    );
    await code.fill(totpNow(secret));
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByTestId("balance")).toHaveText("1.000,00 créditos");

    // Perdeu o celular: um código de recuperação entra, uma vez.
    await signOutAndIn(page, email);
    await page.getByRole("button", { name: /usar um código de recuperação/ }).click();
    await page.getByLabel("Código de recuperação").fill(codes[0]!);
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByTestId("balance")).toHaveText("1.000,00 créditos");

    await page.goto("/seguranca");
    await page.getByLabel("Sua senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Desligar" }).click();
    await expect(page.getByTestId("two-factor-status")).toHaveText(
      "Login em duas etapas desligado.",
    );
    await expect(page.getByTestId("two-factor-off")).toBeVisible();
  });

  test("conta demo não liga o 2FA, nem pela API", async ({ page, context }) => {
    await freshIp(context);
    await page.goto("/entrar");
    await page.getByTestId("demo-accounts").getByRole("button", { name: "Jogador demo" }).click();
    await expect(page.getByTestId("balance")).toBeVisible();
    await page.goto("/seguranca");
    await expect(page.getByText(/Conta de demonstração/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Ligar login em duas etapas" })).toHaveCount(0);
    const res = await page.request.post("/api/auth/two-factor/enable", {
      data: { password: "crava-demo-2026" }, // gitleaks:allow (senha fictícia da demo)
    });
    expect(res.status()).toBe(403);
  });
});
