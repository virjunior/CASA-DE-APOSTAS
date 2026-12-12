import AxeBuilder from "@axe-core/playwright";
import { expect, type BrowserContext, type Page } from "@playwright/test";

const rand255 = () => Math.floor(Math.random() * 255);

/** IP fictício por teste: o limite de tentativas do Better Auth é por x-forwarded-for. */
export async function freshIp(context: BrowserContext) {
  await context.setExtraHTTPHeaders({
    "x-forwarded-for": `10.${rand255()}.${rand255()}.${rand255()}`,
  });
}

export const uniqueEmail = (tag: string) =>
  `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@teste.invalid`;

/** Cria uma conta nova e espera o saldo de boas-vindas aparecer. */
export async function signUp(page: Page, tag: string) {
  await freshIp(page.context());
  const email = uniqueEmail(tag);
  await page.goto("/cadastro");
  await page.getByRole("textbox", { name: "Nome" }).fill("Teste E2E");
  await page.getByRole("textbox", { name: "E-mail" }).fill(email);
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill("senha-de-teste-123");
  await page.getByRole("checkbox", { name: /18 anos/ }).check();
  await page.getByRole("button", { name: /Criar conta e ganhar/ }).click();
  await expect(page.getByTestId("balance")).toHaveText("1.000,00 créditos", { timeout: 30_000 });
  return email;
}

export async function expectNoAxeViolations(page: Page) {
  // No Next 16 o <title> chega por streaming depois do conteúdo; sem esperar, o axe às vezes acusava "document-title".
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`),
  ).toEqual([]);
}

/** Linhas de jogos que ainda não começaram: odd estável, sem suspensão do ao vivo. */
export function upcomingRows(page: Page) {
  return page.getByTestId("event-row").filter({ hasNot: page.getByTestId("live-badge") });
}

/**
 * O bilhete fica na coluna da direita no desktop largo e numa gaveta embaixo nas telas menores. Espera um dos dois
 * aparecer antes de escolher: logo depois de um reload, `isVisible` dava falso no celular e o teste ia pro lado errado.
 */
export async function openSlip(page: Page) {
  const sheetButton = page.getByRole("button", { name: /^Bilhete ·/ });
  const aside = page.getByRole("complementary", { name: "Bilhete de apostas" });
  await expect(sheetButton.or(aside).filter({ visible: true }).first()).toBeVisible();
  if (await sheetButton.isVisible()) {
    await sheetButton.click();
    return page.getByRole("dialog");
  }
  return aside;
}
