import { execFileSync } from "node:child_process";
import { expect, test } from "./fixtures";
import { expectNoAxeViolations, openSlip, signUp, upcomingRows } from "./helpers";

const makeAdmin = (email: string) =>
  execFileSync("pnpm", ["exec", "tsx", "scripts/make-admin.mts", email], {
    stdio: "pipe",
    shell: true,
  });

/** Primeira odd do texto ("2,15" → 2150); o sr-only de tendência vem depois. */
const toMilli = (text: string) =>
  Math.round(Number(/\d+,\d+/.exec(text)![0].replace(",", ".")) * 1000);

test.describe("risco ativo (D45)", () => {
  test("aposta grande mexe a odd e o limite por mercado barra a segunda", async ({
    page,
  }, testInfo) => {
    test.slow();
    const email = await signUp(page, "risco");
    await page.goto("/esportes/futebol");
    // Uma linha do meio, diferente por projeto: as outras specs apostam nas três primeiras, e a odd mexida aqui
    // (inclusive pelo outro projeto rodando junto) não pode virar "as odds mudaram" no meio de outro teste.
    const row = upcomingRows(page).nth(testInfo.project.name === "mobile" ? 5 : 4);
    // Daqui em diante, na página do jogo: depois do reload a lista pode ter outra ordem, a página do jogo não.
    const href = await row.getByRole("link").first().getAttribute("href");
    await page.goto(href!);
    const odd = page.getByRole("region", { name: "Resultado final" }).getByRole("button").first();
    const before = toMilli(await odd.locator(".tabular").innerText());
    await odd.click();
    await expect(odd).toHaveAttribute("aria-pressed", "true");

    let slip = await openSlip(page);
    await slip.getByLabel(/^Valor em/).fill("450");
    await slip.getByRole("button", { name: "Apostar 450,00" }).click();
    await expect(slip.getByText("Aposta feita")).toBeVisible({ timeout: 20_000 });

    await page.reload();
    const after = toMilli(await odd.locator(".tabular").innerText());
    expect(after).toBeLessThan(before);

    // 450 de 500 já usados no mercado: 100 passa do limite.
    await odd.click();
    await expect(odd).toHaveAttribute("aria-pressed", "true");
    slip = await openSlip(page);
    await slip.getByLabel(/^Valor em/).fill("100");
    await slip.getByRole("button", { name: "Apostar 100,00" }).click();
    await expect(slip.getByText(/Limite deste mercado/)).toBeVisible({ timeout: 20_000 });
    await expect(slip.getByText(/até 50,00/)).toBeVisible();

    makeAdmin(email);
    await page.goto("/admin/risco");
    await expect(page.getByTestId("risk-book")).toBeVisible();
    await expect(page.getByTestId("risk-profiles")).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
