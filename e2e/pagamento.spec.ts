import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

const main = (page: Page) => page.locator("main").filter({ visible: true });

async function novaConta(page: Page, nome: string, valor: string, dia: string, guardado: string) {
  await page.goto("/contas/nova");
  await page.getByLabel("Nome").fill(nome);
  await page.getByLabel("Valor da conta").fill(valor);
  await page.getByLabel("Vence todo dia").fill(dia);
  await page.getByRole("radio", { name: "Sim, já tenho uma parte" }).click();
  await page.getByLabel("Quanto já está separado para esta conta?").fill(guardado);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page).toHaveURL("/contas");
}

test("conta com o valor todo guardado: 'Já paguei' aparece sem esperar o vencimento", async ({ page }) => {
  await signIn(page);
  await novaConta(page, "Internet", "50", "15", "50"); // coberta
  await novaConta(page, "Luz", "40", "20", "10"); // ainda falta

  // O botão só existe para a conta coberta.
  await expect(main(page)).toContainText("Valor todo guardado");
  await expect(page.getByRole("button", { name: "Já paguei Internet" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Já paguei Luz/ })).toHaveCount(0);

  // Pede confirmação, e dá para desistir.
  await page.getByRole("button", { name: "Já paguei Internet" }).click();
  const confirmar = page.getByRole("group", { name: "Confirmar que Internet foi paga" });
  await expect(confirmar).toContainText("Você já pagou Internet (€50)?");
  await confirmar.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("button", { name: "Já paguei Internet" })).toBeVisible();

  // Confirma: a conta passa para o próximo vencimento, sem o valor guardado, e o botão some.
  await page.getByRole("button", { name: "Já paguei Internet" }).click();
  await page.getByRole("button", { name: "Sim, já paguei" }).click();
  await expect(page.getByRole("button", { name: "Já paguei Internet" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Internet/ }).first()).toContainText("€0 guardados");

  // O pagamento fica no extrato da conta.
  await page.getByRole("link", { name: /Internet/ }).first().click();
  await expect(page.getByTestId("history")).toContainText("Vencimento pago");
  await expect(page.getByTestId("history")).toContainText("−€50");
  await expect(page.getByRole("button", { name: /Já paguei/ })).toHaveCount(0);
});

test("na tela da conta também aparece o 'Já paguei' quando ela está coberta", async ({ page }) => {
  await signIn(page);
  await novaConta(page, "Água", "30", "10", "30");
  await page.getByRole("link", { name: /Água/ }).first().click();
  await expect(page.getByRole("button", { name: "Já paguei Água" })).toBeVisible();
  // A página acabou de abrir: espera a interatividade carregar antes de clicar.
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Já paguei Água" }).click();
  await page.getByRole("button", { name: "Sim, já paguei" }).click();
  await expect(page.getByRole("button", { name: /Já paguei/ })).toHaveCount(0);
  await expect(page.getByTestId("history")).toContainText("Vencimento pago");
});
