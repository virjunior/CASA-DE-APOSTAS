import { execFileSync } from "node:child_process";
import { expect, test } from "./fixtures";
import { openSlip, signUp } from "./helpers";

/** Jogos só deste teste (scripts/e2e-fixture.mts): o horário anda quando o teste manda, não com o relógio. */
const fixture = (...args: string[]) =>
  execFileSync("pnpm", ["exec", "tsx", "scripts/e2e-fixture.mts", ...args], {
    stdio: "pipe",
    shell: true,
  }).toString();

const cents = (text: string) => Math.round(Number(text.replace(/\./g, "").replace(",", ".")) * 100);
const credits = (c: number) =>
  (c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

test("jornada: cadastro → múltipla → cash out → ao vivo → liquidação → extrato", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const ids = JSON.parse(fixture("create").trim().split("\n").pop()!) as [string, string];

  // 1. Cadastro: 1.000 créditos de boas-vindas.
  await signUp(page, "jornada");

  // 2. Múltipla com a vitória do mandante nos dois jogos.
  for (const id of ids) {
    await page.goto(`/evento/${id}`);
    const odd = page.getByRole("region", { name: "Resultado final" }).getByRole("button").first();
    await odd.click();
    await expect(odd).toHaveAttribute("aria-pressed", "true");
  }
  const slip = await openSlip(page);
  await expect(slip.getByTestId("slip-item")).toHaveCount(2);
  await slip.getByRole("radio", { name: "Múltipla" }).click();
  await slip.getByLabel("Valor", { exact: true }).fill("20");
  await slip.getByRole("button", { name: "Apostar 20,00" }).click();
  await expect(slip.getByText("Aposta feita")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("balance").first()).toHaveText("980,00 créditos", {
    timeout: 20_000,
  });

  // 3. Cash out de metade antes do jogo.
  await page.goto("/apostas");
  const card = page.getByTestId("bet-card").first();
  await expect(card).toContainText("Múltipla · 2 seleções");
  await card.getByRole("button", { name: /Encerrar aposta/ }).click();
  await card.getByText("50%", { exact: true }).click();
  const confirm = card.getByRole("button", { name: /^Encerrar por / });
  const cashOutCents = cents((await confirm.textContent())!.replace("Encerrar por", "").trim());
  expect(cashOutCents).toBeGreaterThan(0);
  await confirm.click();
  await expect(card.getByTestId("bet-status")).toHaveText(/Encerrada em parte/i, {
    timeout: 20_000,
  });
  await expect(card.getByTestId("bet-cashed")).toHaveText(credits(cashOutCents));

  // 4. Ao vivo: os dois jogos começam há 30 minutos; placar e relógio na página do evento.
  fixture("shift", "30", ...ids);
  await page.goto(`/evento/${ids[0]}`);
  await expect(page.getByTestId("live-scoreboard")).toBeVisible();
  await expect(page.getByTestId("scoreboard-clock")).not.toBeEmpty();
  await expect(page.getByTestId("scoreboard-score")).toHaveText(/\d+ – \d+/);
  await page.goto("/apostas");
  await expect(page.getByTestId("bet-card").first().getByTestId("bet-status")).toHaveText(
    /Encerrada em parte/i,
  );

  // 5. Liquidação: os jogos acabaram (início há 200 min; futebol dura 115). Abrir /apostas liquida.
  fixture("shift", "200", ...ids);
  await page.goto("/apostas?situacao=resolvidas");
  const settled = page.getByTestId("bet-card").first();
  await expect(settled.getByTestId("bet-status")).toHaveText(/^(Ganhou|Perdeu)$/, {
    timeout: 20_000,
  });
  const won = (await settled.getByTestId("bet-status").textContent()) === "Ganhou";
  const returnCents = cents((await settled.getByTestId("bet-return").textContent())!);
  expect(won ? returnCents > 0 : returnCents === 0).toBe(true);

  // 6. Extrato: boas-vindas, aposta, cash out e (se ganhou) prêmio; o saldo fecha a conta.
  await page.goto("/extrato");
  const entries = page.getByTestId("ledger-entry");
  await expect(entries).toHaveCount(won ? 4 : 3);
  await expect(entries.filter({ hasText: "Cash out" })).toHaveCount(1);
  await expect(entries.filter({ hasText: "Prêmio" })).toHaveCount(won ? 1 : 0);
  await expect(page.getByTestId("balance").first()).toHaveText(
    `${credits(100_000 - 2_000 + cashOutCents + returnCents)} créditos`,
  );
});
