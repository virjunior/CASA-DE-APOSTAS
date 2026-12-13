import { execFileSync } from "node:child_process";
import { expect, test } from "./fixtures";
import { expectNoAxeViolations, signUp } from "./helpers";

const makeAdmin = (email: string) =>
  execFileSync("pnpm", ["exec", "tsx", "scripts/make-admin.mts", email], {
    stdio: "pipe",
    shell: true,
  });

test.describe("pagamentos de demonstração (D46)", () => {
  test("Pix fictício credita uma vez, saque sai do saldo e o admin aprova", async ({ page }) => {
    test.slow();
    const email = await signUp(page, "pix");
    await page.goto("/carteira");

    const pix = page.getByTestId("pix-deposit");
    await pix.getByRole("button", { name: "100,00", exact: true }).click();
    await expect(pix.getByRole("button", { name: "100,00", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await pix.getByRole("button", { name: /^Gerar Pix de 100,00/ }).click();
    await expect(page.getByTestId("pix-qr")).toBeVisible();
    await expect(page.getByTestId("pix-copy-paste")).toHaveValue(/DEMO.*NAO-PAGUE/);
    await expectNoAxeViolations(page);

    await pix.getByRole("button", { name: "Simular pagamento (demo)" }).click();
    await expect(page.getByTestId("pix-status")).toHaveText("Pix recebido.");
    await expect(page.getByTestId("balance")).toHaveText("1.100,00 créditos");
    await expect(page.getByTestId("pix-history")).toContainText("Pago");

    const withdraw = page.getByTestId("withdraw");
    await withdraw.getByLabel("Valor do saque").fill("50");
    await withdraw.getByRole("button", { name: "Pedir saque" }).click();
    await expect(page.getByTestId("withdraw-status")).toContainText("pedido");
    await expect(page.getByTestId("balance")).toHaveText("1.050,00 créditos");
    await expect(page.getByTestId("withdraw-history")).toContainText("Na fila");

    makeAdmin(email);
    await page.goto("/admin/pagamentos");
    const row = page.getByTestId("withdraw-queue").getByRole("listitem").filter({ hasText: email });
    await expect(row).toContainText("50,00");
    await expect(page.getByTestId("reconciliation")).toBeVisible();
    await expectNoAxeViolations(page);
    await row.getByRole("button", { name: /^Aprovar saque/ }).click();
    await expect(row).toHaveCount(0);

    await page.goto("/admin/auditoria");
    await expect(page.getByText("Aprovou saque").first()).toBeVisible();

    await page.goto("/carteira");
    await expect(page.getByTestId("withdraw-history")).toContainText("Aprovado");
    await expect(page.getByTestId("balance")).toHaveText("1.050,00 créditos");
  });

  test("webhook com assinatura falsa é recusado", async ({ request }) => {
    const body = JSON.stringify({
      id: "evt_falso",
      type: "pix.paid",
      txid: "nao-existe",
      amountCents: 10_000,
    });
    const res = await request.post("/api/pix/webhook", {
      data: body,
      headers: {
        "content-type": "application/json",
        "x-crava-signature": "v1=" + "0".repeat(64),
        "x-crava-timestamp": String(Math.floor(Date.now() / 1000)),
      },
    });
    expect(res.status()).toBe(401);
  });

  test("carteira sem login pede para entrar", async ({ page }) => {
    await page.goto("/carteira");
    await expect(page.getByText("Entre para ver sua carteira")).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
