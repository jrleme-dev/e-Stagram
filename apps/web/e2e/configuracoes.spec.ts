import { test, expect, type Page } from "@playwright/test";
import { abrirSecao } from "./util";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const axePath = createRequire(pathToFileURL(process.cwd() + "/").href).resolve("axe-core/axe.min.js");

// Configurações (fatia 8): perfil, foto e 2FA opcional. Só roda com E2E_CONFIG=1 e a conta de teste já criada (E2E_EMAIL, E2E_SENHA).
const EMAIL = process.env.E2E_EMAIL ?? "";
const SENHA = process.env.E2E_SENHA ?? "";
test.skip(process.env.E2E_CONFIG !== "1" || !EMAIL || !SENHA, "defina E2E_CONFIG=1, E2E_EMAIL e E2E_SENHA");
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

test("editar perfil: salva, valida e mostra no perfil", async ({ page }) => {
  await entrar(page);
  await page.goto("/configuracoes");
  await expect(page.getByRole("heading", { name: "Foto de perfil" })).toBeVisible();
  await abrirSecao(page, "Perfil");
  await page.getByLabel("Bio").fill("Bio de teste e2e");
  await page.getByLabel("Cargo (opcional)").fill("Analista E2E");
  await page.getByLabel("Setor (opcional)").fill("Qualidade");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Perfil salvo" })).toBeVisible();

  // Bio acima de 160 desabilita o botão; @usuario inválido é recusado pelo servidor.
  await page.getByLabel("Bio").fill("x".repeat(161));
  await expect(page.getByRole("button", { name: "Salvar perfil" })).toBeDisabled();
  await page.getByLabel("Bio").fill("Bio de teste e2e");
  await page.getByLabel("@usuario").fill("a");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "@usuario" })).toBeVisible();
  await page.reload();
  const usuario = await page.getByLabel("@usuario").inputValue();
  expect(usuario.length).toBeGreaterThan(2);
  await page.goto(`/u/${usuario}`);
  await expect(page.getByText("Bio de teste e2e")).toBeVisible();
  await expect(page.getByText("Analista E2E · Qualidade")).toBeVisible();
});

test("foto: trocar, aparecer em /avatar, remover; arquivo ruim é recusado", async ({ page }) => {
  await entrar(page);
  await page.goto("/configuracoes");
  const usuario = await page.getByLabel("@usuario").inputValue();
  await abrirSecao(page, "Foto de perfil");

  // Começa sem foto (o teste pode ter sido interrompido antes).
  const remover = page.getByRole("button", { name: "Remover foto" });
  if (await remover.isVisible()) {
    await remover.click();
    await expect(page.getByRole("status").filter({ hasText: "Foto removida" })).toBeVisible();
  }

  // Sem foto: /avatar responde 200 com GIF transparente (nada de 404 no console).
  const semFoto = await page.request.get(`/avatar/${usuario}`);
  expect(semFoto.status()).toBe(200);
  expect(semFoto.headers()["content-type"]).toBe("image/gif");

  const png = await sharp({ create: { width: 900, height: 600, channels: 3, background: { r: 20, g: 120, b: 220 } } }).png().toBuffer();
  await page.locator('input[type="file"]').setInputFiles({ name: "x.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("status").filter({ hasText: "Foto atualizada" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remover foto" })).toBeVisible();

  // A imagem realmente carrega na tela (a CSP deixa passar o redirecionamento para a URL assinada).
  await expect.poll(() => page.locator('main img[src^="/avatar/"]').first().evaluate((i: HTMLImageElement) => i.naturalWidth), { timeout: 10_000 }).toBe(320);

  // Agora a rota manda (302, cache privado e curto) para uma URL assinada de um WebP quadrado.
  const red = await page.request.get(`/avatar/${usuario}`, { maxRedirects: 0 });
  expect(red.status()).toBe(302);
  expect(red.headers()["cache-control"]).toBe("private, max-age=60");
  const destino = red.headers()["location"];
  expect(destino).toContain("/storage/v1/object/sign/avatares/");
  const arq = await page.request.get(destino);
  expect(arq.headers()["content-type"]).toBe("image/webp");
  const meta = await sharp(await arq.body()).metadata();
  expect(meta.format).toBe("webp");
  expect([meta.width, meta.height]).toEqual([320, 320]);

  // Rota rejeita @usuario esquisito sem erro de servidor.
  const estranho = await page.request.get(`/avatar/${encodeURIComponent("../../etc")}`);
  expect(estranho.status()).toBe(200);
  expect(estranho.headers()["content-type"]).toBe("image/gif");

  // Arquivo que não é imagem (SVG com script) é recusado.
  await page.locator('input[type="file"]').setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>") });
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível usar essa imagem" })).toBeVisible();

  await page.getByRole("button", { name: "Remover foto" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Foto removida" })).toBeVisible();
  const depois = await page.request.get(`/avatar/${usuario}`);
  expect(depois.headers()["content-type"]).toBe("image/gif");
});

test("anônimo não acessa /avatar nem /configuracoes", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const r = await page.request.get("/avatar/junior.leme", { maxRedirects: 0 });
  expect([307, 308, 401]).toContain(r.status());
  await page.goto("/configuracoes");
  await expect(page).toHaveURL(/\/entrar/);
  await ctx.close();
});

test("2FA opcional: seção aparece, ligar leva ao fluxo com retorno seguro; acessibilidade", async ({ page }) => {
  await entrar(page);
  await page.goto("/configuracoes");
  await abrirSecao(page, "Verificação em duas etapas");
  await expect(page.getByText("desligada", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Ligar verificação em duas etapas" }).click();
  await expect(page).toHaveURL(/\/2fa\/configurar\?proxima=%2Fconfiguracoes/);
  await expect(page.getByRole("button", { name: "Começar" })).toBeVisible();
  // open redirect: proxima externo é ignorado pela página (continua carregando normalmente).
  await page.goto("/2fa/configurar?proxima=https://evil.example");
  await expect(page.getByRole("button", { name: "Começar" })).toBeVisible();
  await page.goto("/configuracoes");
  await axe(page);
});
