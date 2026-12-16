import { expect, type Page } from "@playwright/test";

/** Abre um item da tela de Preferências (menu expansível). Não faz nada se já estiver aberto. */
export async function abrirSecao(page: Page, titulo: string) {
  const item = page.locator("details").filter({ has: page.getByRole("heading", { name: titulo, exact: true }) });
  if ((await item.getAttribute("open")) === null) await item.locator("summary").click();
  await expect(item).toHaveAttribute("open", "");
}

/** Sair agora é o item "Desconectar" das Preferências (o topo só tem o avatar). */
export async function desconectar(page: Page) {
  if (!/\/configuracoes/.test(page.url())) await page.goto("/configuracoes");
  await page.getByRole("button", { name: "Desconectar" }).click();
}
