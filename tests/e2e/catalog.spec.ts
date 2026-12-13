import { expect, test } from "./fixtures";
import { expectNoAxeViolations, signUp, upcomingRows } from "./helpers";

test.describe("catálogo", () => {
  test("esportes → liga → jogo, com mercados do seed", async ({ page }) => {
    await page.goto("/esportes");
    await expect(page.getByRole("heading", { level: 1, name: "Esportes" })).toBeVisible();
    await expect(page.getByTestId("event-row").first()).toBeVisible();

    await page.goto("/esportes/futebol");
    await expect(page.getByRole("heading", { level: 1, name: "Futebol" })).toBeVisible();
    await page
      // Começa com o nome: os cards de destaque também citam a liga, mas depois do horário.
      .getByRole("link", { name: /^Liga Nacional A/ })
      .first()
      .click();
    await expect(page.getByRole("heading", { level: 1, name: "Liga Nacional A" })).toBeVisible();

    await upcomingRows(page).first().getByRole("link").first().click();
    await expect(page).toHaveURL(/\/evento\//);
    await expect(page.getByRole("region", { name: "Resultado final" })).toBeVisible();
    await expect(page.getByTestId("market").first().getByRole("button").first()).toBeEnabled();
  });

  test("odd escolhida fica marcada entre páginas e entre abas", async ({ page, context }) => {
    await page.goto("/esportes/futebol");
    const row = upcomingRows(page).first();
    const odd = row.getByRole("button", { name: /^Empate, / });
    await odd.click();
    await expect(odd).toHaveAttribute("aria-pressed", "true");

    // Outra aba enxerga a mesma escolha; desmarcar lá desmarca aqui.
    const other = await context.newPage();
    await other.goto("/esportes/futebol");
    const otherOdd = upcomingRows(other)
      .first()
      .getByRole("button", { name: /^Empate, / });
    await expect(otherOdd).toHaveAttribute("aria-pressed", "true");
    await otherOdd.click();
    await expect(odd).toHaveAttribute("aria-pressed", "false");
  });

  test("ao vivo lista só jogos em andamento", async ({ page }) => {
    await page.goto("/ao-vivo");
    await expect(page.getByRole("heading", { level: 1, name: "Ao vivo" })).toBeVisible();
    const rows = page.getByTestId("event-row");
    // No apito final o relógio já mostra "Encerrado", antes de o jogo sair da lista.
    if (await rows.count()) await expect(rows.first()).toContainText(/Ao vivo|Encerrado/i);
  });

  test("evento inexistente mostra página de não encontrado", async ({ page }) => {
    await page.goto("/evento/nao-existe");
    // O <title> também vem no <body> (metadata por streaming do Next 16) e casa com o texto: só o que se vê.
    await expect(
      page
        .getByText(/não encontrad/i)
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
  });

  test("favoritar pede login e depois aparece em Favoritos", async ({ page }) => {
    await page.goto("/favoritos");
    await expect(page.getByText("Entre para guardar favoritos")).toBeVisible();

    await signUp(page, "fav");
    await page.goto("/esportes/futebol");
    const row = page.getByTestId("event-row").first();
    const href = await row.getByRole("link").first().getAttribute("href");
    const star = row.getByRole("button", { name: /^Favoritar/ });
    await star.click();
    // A estrela acende na hora (otimista); espera a ação no servidor terminar antes de sair da página.
    await expect(star).toBeEnabled();
    await expect(star).toHaveAttribute("aria-pressed", "true");

    await page.goto("/favoritos");
    await expect(page.getByTestId("event-row")).toHaveCount(1);
    // Compara pelo link do jogo: o texto da linha muda com o minuto, se o jogo estiver ao vivo.
    await expect(page.getByTestId("event-row").getByRole("link").first()).toHaveAttribute(
      "href",
      href!,
    );
  });

  for (const path of ["/esportes", "/esportes/futebol", "/ao-vivo", "/esportes/turfe"]) {
    test(`${path} sem violações de acessibilidade (axe, WCAG AA)`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoAxeViolations(page);
    });
  }

  test("página de evento sem violações de acessibilidade", async ({ page }) => {
    await page.goto("/esportes/futebol");
    await page.getByTestId("event-row").first().getByRole("link").first().click();
    await expect(page.getByTestId("market").first()).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("sem rolagem horizontal", async ({ page }) => {
    for (const path of ["/esportes", "/esportes/futebol"]) {
      await page.goto(path);
      await expect(page.getByTestId("event-row").first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });

  test("no celular, nenhuma página rola para o lado", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "só no celular");
    for (const url of ["/esportes", "/esportes/futebol", "/ao-vivo", "/apostas", "/extrato"]) {
      await page.goto(url);
      await expect(page.locator("h1").first()).toBeVisible();
      await page.waitForTimeout(1500); // listas e chips chegam em streaming
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, url).toBeLessThanOrEqual(0);
    }
  });

  test("logado, o cabeçalho cabe nos celulares estreitos (360 e 375 px)", async ({ page }, info) => {
    test.skip(info.project.name !== "mobile", "só no celular");
    await signUp(page, "header-estreito");
    for (const width of [360, 375]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/esportes");
      await expect(page.getByTestId("balance")).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${width}px`).toBeLessThanOrEqual(0);
      // O nome sai, mas o link do logo continua dizendo para onde vai.
      await expect(page.getByRole("link", { name: "Crava Bet, início" })).toBeVisible();
    }
  });
});
