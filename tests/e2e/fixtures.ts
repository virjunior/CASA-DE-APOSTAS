import { test as base, expect, type Page } from "@playwright/test";

/**
 * O `test` dos E2E: igual ao do Playwright, mas `page.goto` e `page.reload` só voltam quando o streaming da página
 * terminou. O React guarda cada trecho que chega por streaming num `div hidden#S:n` e só depois o põe no lugar;
 * nesse meio-tempo (medido: até 7 trechos por ~1 s na roleta) um `getByTestId` acha a cópia oculta também e o modo
 * estrito falha. O usuário nunca vê a cópia. Navegação por clique (RSC) não usa esses trechos.
 */
export async function streamed(page: Page) {
  await expect(page.locator("div[hidden][id^='S:']")).toHaveCount(0, { timeout: 15_000 });
}

export const test = base.extend({
  // `provide` em vez do `use` da doc do Playwright: o lint do React confunde com o hook `use`.
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    page.goto = async (...args) => {
      const res = await goto(...args);
      await streamed(page);
      return res;
    };
    page.reload = async (...args) => {
      const res = await reload(...args);
      await streamed(page);
      return res;
    };
    await provide(page);
  },
});

export { expect };
export type { Page };
