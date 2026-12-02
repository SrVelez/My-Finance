import { expect, test } from "@playwright/test";
import { quickOnboarding, signIn, tid, typeAmount } from "./helpers";

test("Resumo: ganhos da semana e do mês, e renda contra contas fixas", async ({ page }) => {
  // Cada teste é uma pessoa nova, sem dados.
  await signIn(page);
  await quickOnboarding(page);

  // Recebi €2000 (o suficiente para sobrar livre em qualquer data)
  await page.getByRole("link", { name: "+ Recebi" }).click();
  await typeAmount(page, "2000");
  await page.getByRole("button", { name: "Ver distribuição" }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await expect(page).toHaveURL("/");

  // Resumo: livre da semana, nada gasto ainda
  await page.getByRole("link", { name: "Resumo" }).click();
  await expect(page).toHaveURL("/resumo");
  await expect(page.getByRole("heading", { name: "Resumo" })).toBeVisible();
  await expect(tid(page, "ganhos-semana")).toHaveText("€2.000");
  await expect(tid(page, "ganhos-mes")).toHaveText("€2.000");
  // Sem o gráfico de ritmo; no lugar, ganhos e a fatia das contas fixas
  await expect(page.getByRole("heading", { name: "Ritmo da semana" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Renda e contas fixas" })).toBeVisible();
  await expect(tid(page, "renda-frase")).toBeVisible();

  // Período "Mês" aparece e fica lembrado depois de recarregar
  await page.getByRole("radio", { name: "Mês" }).click();
  await expect(page.getByRole("heading", { name: "Gastos por categoria" })).toBeVisible();
  await expect(page.getByText("Seu histórico aparece depois de 3 recebimentos. Faltam 2.").first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: "Mês" })).toHaveAttribute("aria-checked", "true");
});
