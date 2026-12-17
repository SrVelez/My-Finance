import { expect, test } from "@playwright/test";
import { quickOnboarding, signIn } from "./helpers";

test("ajustar o livre para gastar: editar o valor, ver no extrato e desfazer", async ({ page }) => {
  // Cada teste é uma pessoa nova, sem dados: o livre começa em €0.
  await signIn(page);
  await quickOnboarding(page);
  await expect(page).toHaveURL("/");
  const main = page.locator("main").filter({ visible: true });
  await expect(main).toContainText("Livre para gastar esta semana");
  // Espera a interatividade carregar antes de abrir a folha.
  await page.waitForLoadState("networkidle");

  await page.getByRole("button", { name: "Ajustar o livre para gastar" }).click();
  const sheet = page.getByRole("dialog", { name: "Ajustar o livre para gastar" });
  await expect(sheet.getByTestId("current-free")).toContainText("€0");

  // Sem mudar o valor, não dá para confirmar
  await expect(sheet.getByRole("button", { name: "Confirmar" })).toBeDisabled();

  await sheet.getByLabel("Quanto deveria constar de livre").fill("150");
  await expect(sheet.getByTestId("free-effect")).toContainText("O livre aumenta €150 e passa a ser €150.");
  await sheet.getByRole("button", { name: "Confirmar" }).click();

  // O número grande já mostra o novo livre, e o aviso oferece "Desfazer"
  const toast = page.getByRole("status");
  await expect(toast).toContainText("Livre ajustado");
  await expect(main).toContainText("€150");
  await expect(page.getByTestId("statement")).toContainText("Livre da semana ajustado");
  await expect(page.getByTestId("statement")).toContainText("Você aumentou o livre");

  await toast.getByRole("button", { name: "Desfazer" }).click();
  await expect(toast).toContainText("Desfeito.");
  await expect(page.getByTestId("statement")).toHaveCount(0);
});
