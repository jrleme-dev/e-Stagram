import { test, expect, type Page } from "@playwright/test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const axePath = createRequire(pathToFileURL(process.cwd() + "/").href).resolve("axe-core/axe.min.js");

// Instants (fatia 7). Só roda com E2E_INSTANTS=1 e a conta de teste já criada (E2E_EMAIL, E2E_SENHA).
// Pré-requisito no banco dev (ver e2e/README.md): a conta de teste e o admin se seguem (seguidores mútuos).
// O teste "abrir" só roda com E2E_INSTANTS_ABRIR=1, depois de a conta de teste ter sido incluída por SQL como destinatária
// de um Instant dela mesma (o banco não proíbe; é o jeito de testar a abertura com uma conta só).
const EMAIL = process.env.E2E_EMAIL ?? "";
const SENHA = process.env.E2E_SENHA ?? "";
test.skip(process.env.E2E_INSTANTS !== "1" || !EMAIL || !SENHA, "defina E2E_INSTANTS=1, E2E_EMAIL e E2E_SENHA");

// Câmera falsa do Chrome: um vídeo de teste, sem pedir permissão a ninguém.
test.use({
  permissions: ["camera"],
  launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
});
test.describe.configure({ mode: "serial" });

async function entrar(page: Page) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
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

test("o card do feed leva aos Instants; a câmera só é liberada em /instants/novo", async ({ page }) => {
  await entrar(page);
  await expect(page.getByRole("complementary", { name: "Instants" })).toBeVisible();
  const outra = await page.goto("/instants");
  expect(outra?.headers()["permissions-policy"]).toContain("camera=()");
  const novo = await page.goto("/instants/novo");
  expect(novo?.headers()["permissions-policy"]).toContain("camera=(self)");
  expect(novo?.headers()["cache-control"]).toContain("no-store");
});

test("enviar com a câmera, desfazer e enviar de novo", async ({ page }) => {
  await entrar(page);
  await page.goto("/instants/novo");
  await expect(page.getByRole("heading", { name: "Novo Instant" })).toBeVisible();
  await expect(page.getByLabel("Prévia da câmera")).toBeVisible();
  await axe(page);

  // vídeo realmente rodando (câmera falsa)
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Tirar foto" }).click();
  await expect(page.getByAltText("Foto que será enviada")).toBeVisible();
  await page.getByLabel("Legenda (opcional)").fill("e2e " + "x".repeat(10));
  await axe(page);
  await page.getByRole("button", { name: "Enviar Instant" }).click();
  await expect(page.getByRole("heading", { name: "Instant enviado" })).toBeVisible();
  await expect(page.getByRole("status").first()).toContainText("Enviado para");
  await page.getByRole("button", { name: /Desfazer/ }).click();
  await expect(page.getByRole("heading", { name: "Instant desfeito" })).toBeVisible();

  // enviar outro (fica ativo) e conferir em "Enviados por você"
  await page.goto("/instants/novo");
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Tirar foto" }).click();
  await page.getByLabel("Legenda (opcional)").fill("e2e ativo");
  await page.getByRole("button", { name: "Enviar Instant" }).click();
  await expect(page.getByRole("heading", { name: "Instant enviado" })).toBeVisible();
  await page.goto("/instants");
  await expect(page.getByText("e2e ativo").first()).toBeVisible();
  await expect(page.getByText(/\d+ de \d+ visualiza/).first()).toBeVisible();
  await axe(page);
});

test("legenda longa demais é recusada na interface", async ({ page }) => {
  await entrar(page);
  await page.goto("/instants/novo");
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Tirar foto" }).click();
  await page.getByLabel("Legenda (opcional)").fill("a".repeat(101));
  await expect(page.getByRole("button", { name: "Enviar Instant" })).toBeDisabled();
});

test("abrir: uma vez só, mesmo com duas abas; reagir; fecha e não volta", async ({ page, context }) => {
  test.skip(process.env.E2E_INSTANTS_ABRIR !== "1", "precisa do Instant semeado por SQL (E2E_INSTANTS_ABRIR=1)");
  await entrar(page);
  await page.goto("/instants");
  const item = page.getByRole("link", { name: "Ver Instant" }).first();
  await expect(item).toBeVisible();
  await axe(page);
  const href = await item.getAttribute("href");
  expect(href).toMatch(/^\/instants\/ver\/[0-9a-f-]{36}$/);

  // Só carregar a página não abre (nem consome): aparece o botão "Abrir".
  await page.goto(href!);
  await expect(page.getByRole("button", { name: "Abrir Instant" })).toBeVisible();
  // Nenhuma foto do Instant antes da confirmação (o avatar de quem enviou é decorativo, sem texto alternativo).
  await expect(page.getByRole("img", { name: /Foto enviada por/ })).toHaveCount(0);
  await axe(page);
  const aba2 = await context.newPage();
  await aba2.goto(href!);
  await expect(aba2.getByRole("button", { name: "Abrir Instant" })).toBeVisible();

  // As duas abas clicam ao mesmo tempo: só uma recebe a foto.
  await Promise.all([page.getByRole("button", { name: "Abrir Instant" }).click(), aba2.getByRole("button", { name: "Abrir Instant" }).click()]);
  const aberta = page.getByRole("img", { name: /Foto enviada por/ });
  const aberta2 = aba2.getByRole("img", { name: /Foto enviada por/ });
  await expect(page.getByRole("heading", { name: "Instant indisponível" }).or(aberta)).toBeVisible();
  await expect(aba2.getByRole("heading", { name: "Instant indisponível" }).or(aberta2)).toBeVisible();
  const quemViu = (await aberta.count()) + (await aberta2.count());
  expect(quemViu).toBe(1);
  const viu = (await aberta.count()) === 1 ? page : aba2;
  if (viu !== aba2) await aba2.close();

  await expect(viu.getByRole("group", { name: "Reagir ao Instant" })).toBeVisible();
  await axe(viu);
  await viu.getByRole("button", { name: "Fogo" }).click();
  await expect(viu.getByText("Reação enviada.")).toBeVisible();
  await expect(viu.getByRole("button", { name: "Coração" })).toBeDisabled();

  // Depois de visto, a página some (nada a mostrar) e a caixa não lista mais.
  await viu.goto(href!);
  await expect(viu.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(viu.getByRole("button", { name: "Abrir Instant" })).toHaveCount(0);
});

test("silenciados: lista, voltar a receber e acessibilidade", async ({ page }) => {
  test.skip(process.env.E2E_INSTANTS_SILENCIADO !== "1", "precisa de uma pessoa silenciada semeada por SQL (E2E_INSTANTS_SILENCIADO=1)");
  await entrar(page);
  await page.goto("/instants");
  await page.getByText("Gerenciar silenciados").click();
  await expect(page.getByRole("button", { name: /Voltar a receber Instants de/ }).first()).toBeVisible();
  await axe(page);
  await page.getByRole("button", { name: /Voltar a receber Instants de/ }).first().click();
  await expect(page.getByRole("button", { name: /Voltar a receber Instants de/ })).toHaveCount(0);
});
