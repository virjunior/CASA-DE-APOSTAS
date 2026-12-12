import { expect, test, type Page } from "./fixtures";
import { expectNoAxeViolations, freshIp } from "./helpers";

/**
 * A lista vem em streaming: espera aparecer uma linha ou o aviso de lista vazia antes de contar.
 * IP próprio: o SSE aceita 30 conexões novas por minuto por IP em produção, e a suíte inteira (toda página com jogo
 * ao vivo abre uma) passa disso; sem isto este teste recebia 429 no fim da rodada.
 */
async function liveRows(page: Page) {
  await freshIp(page.context());
  await page.goto("/ao-vivo");
  await expect(
    page.getByTestId("event-row").or(page.getByText("Nenhum jogo rolando")).first(),
  ).toBeVisible();
  return page.getByTestId("event-row").filter({ has: page.getByTestId("live-badge") });
}

test.describe("ao vivo", () => {
  test("jogo ao vivo mostra placar e relógio", async ({ page }) => {
    const live = await liveRows(page);
    test.skip((await live.count()) === 0, "nenhum jogo ao vivo agora");

    await live.first().getByRole("link").first().click();
    await expect(page).toHaveURL(/\/evento\//);
    const board = page.getByTestId("live-scoreboard");
    const isMatch = (await board.count()) > 0;
    if (isMatch) {
      await expect(page.getByTestId("scoreboard-clock")).not.toBeEmpty();
      await expect(page.getByTestId("scoreboard-score")).toHaveText(/\d+ – \d+/);
    }
    await expect(page).toHaveTitle(/Crava Bet/);
    await expectNoAxeViolations(page);
  });

  test("stream SSE responde com estado do evento e reconecta sem perder nada", async ({ page }) => {
    const live = await liveRows(page);
    test.skip((await live.count()) === 0, "nenhum jogo ao vivo agora");
    const href = await live
      .first()
      .getByRole("link")
      .first()
      .getAttribute("href")
      .catch(() => null);
    test.skip(!href, "nenhum jogo ao vivo agora");
    const id = href!.split("/").pop()!;

    // Duas conexões seguidas (uma reconexão) recebem o estado inteiro do evento logo na primeira mensagem.
    const read = () =>
      page.evaluate(
        (eventId) =>
          new Promise<{ status: string; markets: number }>((resolve, reject) => {
            const es = new EventSource(`/api/live?ids=${eventId}`);
            const timer = setTimeout(() => (es.close(), reject(new Error("sem mensagem"))), 10_000);
            es.onmessage = (e) => {
              clearTimeout(timer);
              es.close();
              const p = JSON.parse(e.data)[eventId];
              resolve({ status: p.status, markets: Object.keys(p.markets).length });
            };
          }),
        id,
      );
    const a = await read();
    const b = await read();
    expect(a.markets).toBeGreaterThan(0);
    expect(b.markets).toBe(a.markets);
    expect(["LIVE", "FINISHED"]).toContain(b.status);
  });
});
