import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const password = "senha-de-teste-123";
// O Next tem um role="alert" próprio (anunciador de rotas), sempre vazio: o filtro pega só o nosso.
const rand255 = () => Math.floor(Math.random() * 255);

// Localizar por papel (getByRole): o Next guarda a tela anterior oculta, e getByLabel acharia o campo escondido.
const uniqueEmail = (tag: string) =>
  `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@teste.invalid`;

test.describe("conta", () => {
  // A 1ª chamada a /api/auth num `next dev` frio compila o Better Auth inteiro: passa de 30 s nesta máquina.
  test.describe.configure({ timeout: 60_000 });

  // O Better Auth limita cadastro e login a 3 tentativas por 10 s por IP. Cada teste ganha um IP fictício próprio
  // (o limite é por x-forwarded-for), senão os testes esbarram no limite uns dos outros.
  let ip = "";
  test.beforeEach(async ({ context }) => {
    ip = `10.${rand255()}.${rand255()}.${rand255()}`;
    await context.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  });

  test("cadastro → saldo 1.000 → sair → entrar de novo", async ({ page }, info) => {
    const email = uniqueEmail(info.project.name);

    await page.goto("/cadastro");
    await page.getByRole("textbox", { name: "Nome" }).fill("Ana Teste");
    await page.getByRole("textbox", { name: "E-mail" }).fill(email);
    await page.getByRole("textbox", { name: "Senha", exact: true }).fill(password);
    await page.getByRole("checkbox", { name: /18 anos/ }).check();
    await page.getByRole("button", { name: /Criar conta e ganhar/ }).click();

    await expect(page).toHaveURL("/esportes", { timeout: 30_000 });
    await expect(page.getByTestId("balance")).toHaveText("1.000,00 créditos");

    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible();

    await page.getByRole("link", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Entrar" })).toBeVisible();
    await page.getByRole("textbox", { name: "E-mail" }).fill(email);
    await page.getByRole("textbox", { name: "Senha", exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.getByTestId("balance")).toHaveText("1.000,00 créditos", { timeout: 20_000 });

    // Logado, a tela de entrada manda para a central de jogos.
    // O redirect acontece no meio do streaming: o goto é abortado de propósito, então espera-se a URL.
    await page.goto("/entrar", { waitUntil: "commit" }).catch(() => {});
    await expect(page).toHaveURL("/esportes");
  });

  test("senha errada mostra o erro sem revelar se o e-mail existe", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByRole("textbox", { name: "E-mail" }).fill(uniqueEmail("nao-existe"));
    await page.getByRole("textbox", { name: "Senha", exact: true }).fill("qualquer-coisa");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText(
      "E-mail ou senha não conferem.",
    );
  });

  test("cadastro vazio aponta os campos e leva o foco ao primeiro", async ({ page }) => {
    await page.goto("/cadastro");
    await page.getByRole("button", { name: /Criar conta e ganhar/ }).click();
    const name = page.getByRole("textbox", { name: "Nome" });
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Confirme que tem 18 anos ou mais.")).toBeVisible();
  });

  test("cadastro direto na API sem confirmar +18 é recusado", async ({
    request,
    baseURL,
  }, info) => {
    const res = await request.post("/api/auth/sign-up/email", {
      data: { name: "Sem idade", email: uniqueEmail(`menor-${info.project.name}`), password },
      headers: { origin: baseURL!, "x-forwarded-for": ip },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).code).toBe("ADULT_REQUIRED");
  });

  test("e-mail repetido é recusado com mensagem clara", async ({
    page,
    request,
    baseURL,
  }, info) => {
    const email = uniqueEmail(`dup-${info.project.name}`);
    const res = await request.post("/api/auth/sign-up/email", {
      data: { name: "Primeira", email, password, adult: true },
      headers: { origin: baseURL!, "x-forwarded-for": ip },
    });
    expect(res.ok()).toBe(true);

    await page.goto("/cadastro");
    await page.getByRole("textbox", { name: "Nome" }).fill("Segunda");
    await page.getByRole("textbox", { name: "E-mail" }).fill(email);
    await page.getByRole("textbox", { name: "Senha", exact: true }).fill(password);
    await page.getByRole("checkbox", { name: /18 anos/ }).check();
    await page.getByRole("button", { name: /Criar conta e ganhar/ }).click();
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toContainText(
      "Já existe uma conta",
    );
  });

  for (const path of ["/entrar", "/cadastro"]) {
    test(`${path} sem violações de acessibilidade (axe, WCAG AA)`, async ({ page }) => {
      await page.goto(path);
      await page
        .getByRole("button", { name: /Entrar|Criar conta e ganhar/ })
        .first()
        .click(); // mostra os erros
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
