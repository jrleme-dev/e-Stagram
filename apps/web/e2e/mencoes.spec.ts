import { test, expect, type Page } from "@playwright/test";
import { desconectar } from "./util";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const axePath = createRequire(pathToFileURL(process.cwd() + "/").href).resolve("axe-core/axe.min.js");

// Menções (fatia 12). Precisa de DUAS contas de teste já criadas: autora (E2E_EMAIL/E2E_SENHA/E2E_USUARIO)
// e marcada (E2E_EMAIL2/E2E_SENHA2/E2E_USUARIO2). Só roda com E2E_MENCOES=1.
const A = { email: process.env.E2E_EMAIL ?? "", senha: process.env.E2E_SENHA ?? "", usuario: process.env.E2E_USUARIO ?? "" };
const B = { email: process.env.E2E_EMAIL2 ?? "", senha: process.env.E2E_SENHA2 ?? "", usuario: process.env.E2E_USUARIO2 ?? "" };
test.skip(process.env.E2E_MENCOES !== "1" || !A.email || !B.email || !A.usuario || !B.usuario, "defina E2E_MENCOES=1 e as duas contas");
test.describe.configure({ mode: "serial" });

async function entrar(page: Page, c: { email: string; senha: string }) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(c.email);
  await page.getByLabel("Senha", { exact: true }).fill(c.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/feed/);
}

async function axe(page: Page) {
  await page.addScriptTag({ path: axePath });
  const r = await page.evaluate(async () => {
    // @ts-expect-error axe é injetado
    const res = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] });
    return res.violations.map((v: { id: string; nodes: unknown[] }) => `${v.id} (${v.nodes.length})`);
  });
  expect(r).toEqual([]);
}

const MARCA = `Olá @${B.usuario}, teste de menção ${Date.now()} @inexistente.zz`;

test("autora: sugestões ao digitar @, escolher por teclado, publicar e ver o link", async ({ page }) => {
  await entrar(page, A);
  await page.goto("/publicar");
  const caixa = page.getByRole("combobox");
  await caixa.fill("Olá @");
  await caixa.pressSequentially(B.usuario.slice(0, 5));
  const lista = page.getByRole("listbox", { name: "Pessoas para marcar" });
  await expect(lista).toBeVisible();
  await expect(lista.getByRole("option").first()).toContainText(`@${B.usuario}`);
  await expect(lista).not.toContainText("teste.local"); // nunca mostra e-mail
  await axe(page);
  await caixa.press("Enter");
  await expect(lista).toBeHidden();
  await expect(caixa).toHaveValue(new RegExp(`^Olá @${B.usuario.replace(".", "\\.")} $`));
  await caixa.fill(MARCA);
  await page.getByRole("button", { name: "Publicar" }).click();
  await expect(page).toHaveURL(/\/feed/);
  const post = page.getByRole("article").filter({ hasText: "teste de menção" }).first();
  await expect(post.getByRole("link", { name: `@${B.usuario}` })).toHaveAttribute("href", `/u/${B.usuario}`);
  await expect(post.getByRole("link", { name: "@inexistente.zz" })).toHaveCount(0);
  await axe(page);
});

test("marcada: vê no sino, abre o post e o push tem preferência própria", async ({ page }) => {
  await entrar(page, B);
  await page.goto("/notificacoes");
  const item = page.getByRole("listitem").filter({ hasText: "marcou você em um post" }).first();
  await expect(item).toBeVisible();
  await axe(page);
  await item.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/post\//);
  await expect(page.getByRole("link", { name: `@${B.usuario}` }).first()).toBeVisible();
  await page.goto("/configuracoes");
  await expect(page.getByRole("heading", { name: "Notificações no aparelho" })).toBeVisible();
  await desconectar(page);
});

test("injeção e HTML nas sugestões e no texto não executam", async ({ page }) => {
  await entrar(page, A);
  await page.goto("/publicar");
  const caixa = page.getByRole("combobox");
  await caixa.fill("<img src=x onerror=window.__x=1> @' or 1=1 -- ");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __x?: number }).__x)).toBeUndefined();
});
