import { expect, test } from "@playwright/test";
import { expectNoAxeViolations, upcomingRows } from "./helpers";

test("turfe: monta uma exata, vê a odd e põe no bilhete", async ({ page }) => {
  await page.goto("/esportes/turfe");
  const href = await upcomingRows(page)
    .first()
    .locator('a[href^="/evento/"]')
    .first()
    .getAttribute("href");
  await page.goto(href!);
  await expect(page).toHaveTitle(/Crava Bet/);

  const picker = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Exata e trifeta" }) })
    .last();
  await expect(picker.getByRole("radio", { name: "Exata" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await picker.getByRole("combobox", { name: "1º lugar" }).selectOption({ index: 1 });
  await picker.getByRole("combobox", { name: "2º lugar" }).selectOption({ index: 1 });
  await expect(picker.getByText("Cada posição precisa de um cavalo diferente.")).toBeVisible();
  await picker.getByRole("combobox", { name: "2º lugar" }).selectOption({ index: 2 });
  await expect(picker.getByTestId("exotic-odd")).toBeVisible({ timeout: 15_000 });
  await expectNoAxeViolations(page);

  await picker.getByRole("button", { name: "Pôr no bilhete" }).click();
  await expect(picker.getByRole("button", { name: "Tirar do bilhete" })).toBeVisible();
});
