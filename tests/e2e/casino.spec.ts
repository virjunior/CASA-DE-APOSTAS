import { expect, test } from "./fixtures";
import { expectNoAxeViolations, signUp } from "./helpers";

test.describe("cassino", () => {
  test("sem conta, a roleta pede para entrar", async ({ page }) => {
    await page.goto("/cassino");
    await page.getByRole("link", { name: /Roleta/ }).click();
    await expect(page).toHaveURL(/\/cassino\/roleta$/);
    await expect(page.getByRole("main").getByText("Entre para jogar")).toBeVisible();
  });

  test("gira a roleta, mexe no saldo e mostra o sorteio verificável", async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await signUp(page, "roleta");
    await page.goto("/cassino/roleta");

    await page.getByTestId("bet-red").click();
    await page.getByTestId("bet-straight:0").click(); // o selo da ficha no zero encosta na borda direita
    await expect(page.getByTestId("table-total")).toHaveText("10,00");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByTestId("spin").click();

    const result = page.getByTestId("spin-result");
    await expect(result).toContainText(/Você ganhou|Não foi desta vez/, { timeout: 20_000 });
    await expect(result).toContainText("Rodada 0.");
    await expect(page.getByTestId("balance")).toHaveText(
      /^(990,00|1\.000,00|1\.170,00) créditos$/,
      {
        timeout: 20_000,
      },
    );
    await expect(page.getByRole("list", { name: "Seus últimos números" })).toBeVisible();

    await page.getByText("Sorteio verificável").click();
    await page.getByRole("button", { name: "Trocar sementes" }).click();
    await expect(page.getByTestId("previous-seed")).toContainText("Par anterior", {
      timeout: 20_000,
    });

    await expectNoAxeViolations(page);

    await page.goto("/extrato");
    await expect(page.getByText("Aposta no cassino").first()).toBeVisible();
  });
});

test.describe("blackjack", () => {
  test("joga uma mão até o fim, mexe no saldo e esconde a carta da banca", async ({ page }) => {
    test.slow();
    await signUp(page, "blackjack");
    await page.goto("/cassino");
    await page.getByRole("link", { name: /Blackjack/ }).click();
    await expect(page).toHaveURL(/\/cassino\/blackjack$/);

    await page.getByRole("radio", { name: "10,00", exact: true }).click();
    await page.getByTestId("bj-deal").click();
    const status = page.getByTestId("bj-status");
    await expect(status).toContainText(/Você tem|Blackjack|Empate|Perdeu|Ganhou/, {
      timeout: 20_000,
    });

    if (await page.getByTestId("bj-stand").isVisible()) {
      await expect(page.getByRole("img", { name: "Carta virada da banca" })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page);
      // A mão aberta continua depois de recarregar.
      await page.reload();
      await page.getByTestId("bj-stand").click();
    }

    await expect(page.getByTestId("bj-outcome")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("img", { name: "Carta virada da banca" })).toHaveCount(0);
    await expect(page.getByTestId("balance")).toHaveText(
      /^(990,00|1\.000,00|1\.010,00|1\.015,00) créditos$/,
      { timeout: 20_000 },
    );
    await expect(page.getByTestId("bj-deal")).toHaveText("Nova mão");
    // Fim da mão: a fileira de apostas e o botão também cabem no celular.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page);
  });
});

test.describe("crash", () => {
  test("saque automático e manual, com o saldo certo e a queda escondida em voo", async ({
    page,
  }) => {
    test.slow();
    await signUp(page, "crash");
    await page.goto("/cassino");
    await page.getByRole("link", { name: /Crash/ }).click();
    await expect(page).toHaveURL(/\/cassino\/crash$/);

    // Alvo 1,01×: 98% das rodadas sacam sozinhas em menos de 1 s; as outras caem em 1,00×.
    await page.getByRole("radio", { name: "10,00", exact: true }).click();
    await page.getByTestId("crash-auto").fill("1,01");
    await page.getByTestId("crash-bet").click();
    await expect(page.getByTestId("crash-outcome")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("balance")).toHaveText(/^(990,00|1\.000,10) créditos$/, {
      timeout: 20_000,
    });
    await expectNoAxeViolations(page);

    // Manual: se a rodada voa, o botão de sacar encerra.
    await page.getByTestId("crash-auto").fill("");
    await page.getByTestId("crash-bet").click();
    const cashout = page.getByTestId("crash-cashout");
    await expect(cashout.or(page.getByTestId("crash-outcome"))).toBeVisible({ timeout: 20_000 });
    if (await cashout.isVisible()) {
      await expectNoAxeViolations(page);
      await cashout.click();
    }
    await expect(page.getByTestId("crash-outcome")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("list").filter({ hasText: "×" }).first()).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
});

test.describe("mines", () => {
  test("abre uma casa e sai, ou acha a mina; o saldo acompanha", async ({ page }) => {
    test.slow();
    await signUp(page, "mines");
    await page.goto("/cassino");
    await page.getByRole("link", { name: /Mines/ }).click();
    await expect(page).toHaveURL(/\/cassino\/mines$/);

    await page.getByRole("radio", { name: "10,00", exact: true }).click();
    await page.getByRole("radio", { name: "1", exact: true }).click();
    await page.getByTestId("mines-start").click();
    await expect(page.getByTestId("mines-cashout")).toBeVisible({ timeout: 20_000 });
    await expectNoAxeViolations(page);

    await page.getByTestId("mines-cell-12").click();
    const cashout = page.getByTestId("mines-cashout");
    // 1 mina: 24 em 25 de chance de a casa estar livre.
    await expect(
      cashout.and(page.getByText(/Sair com/)).or(page.getByTestId("mines-outcome")),
    ).toBeVisible({
      timeout: 20_000,
    });
    if (await page.getByTestId("mines-outcome").isHidden()) {
      await expect(page.getByTestId("mines-cell-12")).toHaveAttribute("data-state", "safe");
      // O foco fica na casa aberta (aria-disabled, não disabled).
      await expect(page.getByTestId("mines-cell-12")).toBeFocused();
      await cashout.click();
    }
    await expect(page.getByTestId("mines-outcome")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-state="mine"]')).toHaveCount(1);
    await expect(page.getByTestId("balance")).toHaveText(/^(990,00|1\.000,31) créditos$/, {
      timeout: 20_000,
    });
    await expectNoAxeViolations(page);
  });
});

test.describe("caça-níquel", () => {
  test("gira, mostra a linha e a tabela, e o saldo acompanha", async ({ page }) => {
    test.slow();
    await signUp(page, "slot");
    await page.goto("/cassino");
    await page.getByRole("link", { name: /Caça-níquel/ }).click();
    await expect(page).toHaveURL(/\/cassino\/caca-niquel$/);
    await expect(page.getByRole("table")).toContainText("1000×");

    await page.getByRole("radio", { name: "10,00", exact: true }).click();
    await page.getByTestId("slot-spin").click();
    const result = page.getByTestId("slot-result");
    // Com animação: os rolos param e só então o resultado aparece.
    await expect(result).toContainText("Rodada 0.", { timeout: 20_000 });
    await expect(result).toContainText(/Você ganhou|Aposta de volta|Não foi desta vez/);
    await expect(page.getByTestId("slot-reels")).toHaveAttribute("aria-label", /^Linha: /);
    // Aposta de 10: o saldo vai a 1.000 − 10 + 10 × (0, 1, 2, 3, 4, 5, 10, 40, 100, 200 ou 1000).
    await expect(page.getByTestId("balance")).toHaveText(
      /^(990,00|1\.0[0-4]0,00|1\.090,00|1\.390,00|1\.990,00|2\.990,00|10\.990,00) créditos$/,
      { timeout: 20_000 },
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page);
  });
});

test.describe("plinko", () => {
  test("solta a bola, mostra a casa e o saldo acompanha", async ({ page }) => {
    test.slow();
    await signUp(page, "plinko");
    await page.goto("/cassino");
    await expect(page.getByText("RTP").first()).toBeVisible();
    await page.getByRole("link", { name: /Plinko/ }).click();
    await expect(page).toHaveURL(/\/cassino\/plinko$/);
    await expect(page.getByTestId("sound-toggle")).toBeVisible();

    await page.getByRole("radio", { name: "10,00", exact: true }).click();
    await page.getByRole("radio", { name: "8", exact: true }).click();
    await page.getByRole("radio", { name: "baixo", exact: true }).click();
    await page.getByTestId("plinko-drop").click();
    const result = page.getByTestId("plinko-result");
    // Com animação: a bola desce os pinos e só então o resultado aparece.
    await expect(result).toContainText("Rodada 0.", { timeout: 20_000 });
    await expect(result).toContainText(/Você recebeu|Não foi desta vez/);
    // 8 linhas, risco baixo, aposta de 10: paga 10 × (0,5; 1; 1,1; 2,1 ou 5,6).
    await expect(page.getByTestId("balance")).toHaveText(
      /^(995,00|1\.000,00|1\.001,00|1\.011,00|1\.046,00) créditos$/,
      { timeout: 20_000 },
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoAxeViolations(page);
  });
});
