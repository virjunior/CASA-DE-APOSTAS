import { expect, test } from "@playwright/test";

test("home carrega com a marca e o aviso de demo", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /Cada lance mexe na odd/i }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Crava Bet, início" }).first()).toBeVisible();
  await expect(page.getByRole("note", { name: "Aviso de demonstração" })).toContainText(
    "créditos fictícios",
  );
  await expect(page).toHaveTitle(/Crava Bet/);
  expect(errors).toEqual([]);
});
