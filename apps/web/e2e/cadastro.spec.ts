import { test, expect, type Page } from "@playwright/test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const axePath = createRequire(pathToFileURL(process.cwd() + "/").href).resolve("axe-core/axe.min.js");

// Fluxo de convite e cadastro. Precisa de um convite de teste (uso único) criado no banco dev:
//   E2E_TOKEN = token em texto, E2E_EMAIL = e-mail do convite, E2E_USUARIO = @usuario reservado no convite.
const TOKEN = process.env.E2E_TOKEN ?? "";
const EMAIL = process.env.E2E_EMAIL ?? "";
const USUARIO = process.env.E2E_USUARIO ?? "";
const SENHA = "Senha-de-teste-" + Math.random().toString(36).slice(2, 10);

test.skip(!TOKEN || !EMAIL || !USUARIO, "defina E2E_TOKEN, E2E_EMAIL e E2E_USUARIO");

test.describe.configure({ mode: "serial" });

test("convite inexistente mostra mensagem neutra", async ({ page }) => {
  await page.goto("/convite/" + "x".repeat(43));
  await expect(page.getByRole("heading", { name: "Convite indisponível" })).toBeVisible();
  await expect(page.getByText(EMAIL)).toHaveCount(0);
});

test("rotas protegidas exigem login e o destino do redirecionamento é validado", async ({ page }) => {
  await page.goto("/admin/convites");
  await expect(page).toHaveURL(/\/entrar\?proxima=%2Fadmin%2Fconvites/);
  await page.goto("/entrar?proxima=https://evil.example/x");
  await page.getByLabel("E-mail").fill("ninguem@teste.com");
  await page.getByLabel("Senha", { exact: true }).fill("senha-qualquer-1");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  expect(page.url()).toContain("localhost");
});

test("cadastro: validações, usuário em uso e conta criada", async ({ page }) => {
  await page.goto("/convite/" + TOKEN);
  await expect(page.getByRole("heading", { name: "Criar conta" })).toBeVisible();
  await expect(page.getByLabel("E-mail do convite")).toHaveValue(EMAIL);
  await expect(page.getByLabel("E-mail do convite")).toHaveAttribute("readonly", "");

  await page.getByLabel("Nome").fill("Pessoa de Teste");
  await page.getByLabel("@usuario").fill(USUARIO);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByLabel("Confirmar senha").fill(SENHA + "x");
  await page.getByLabel("Mostrar senha").first().check();
  await page.getByRole("checkbox", { name: /Li e aceito/ }).check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("A confirmação da senha não confere.")).toBeVisible();

  // nome de sistema reservado
  await page.getByLabel("@usuario").fill("admin");
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByLabel("Confirmar senha").fill(SENHA);
  await page.getByRole("checkbox", { name: /Li e aceito/ }).check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("Esse @usuario não está disponível.")).toBeVisible();

  // cadastro válido
  await page.getByLabel("@usuario").fill(USUARIO);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByLabel("Confirmar senha").fill(SENHA);
  await page.getByRole("checkbox", { name: /Li e aceito/ }).check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(/\/feed/);
  await expect(page.getByRole("tablist", { name: "Feed" })).toBeVisible();
});

test("sessão: cookies HttpOnly, sem token no localStorage, membro não acessa admin", async ({ page, context }) => {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("tablist", { name: "Feed" })).toBeVisible();

  const cookies = (await context.cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(cookies.length).toBeGreaterThan(0);
  for (const c of cookies) {
    expect(c.httpOnly, `cookie ${c.name} deve ser HttpOnly`).toBe(true);
    expect(c.sameSite).toBe("Lax");
  }
  const guardado = await page.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)).join(","));
  expect(guardado).not.toMatch(/sb-|supabase|token/i);

  await page.goto("/admin/convites");
  await expect(page).toHaveURL(/\/feed/);
  await expect(page.getByRole("link", { name: "Convites" })).toHaveCount(0);
});

test("convite usado não vale de novo; login errado é genérico; sair encerra a sessão", async ({ page }) => {
  await page.goto("/convite/" + TOKEN);
  await expect(page.getByRole("heading", { name: "Convite indisponível" })).toBeVisible();

  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA + "errada");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();

  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("tablist", { name: "Feed" })).toBeVisible();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/entrar/);
});

// Feed (fatia 3b). Pré-requisito: 25 posts de teste de OUTRA pessoa no banco dev, com texto "E2E seed 01".."E2E seed 25"
// (criados direto no SQL; ver README). A pessoa de teste não segue ninguém.
test("feed: abre em Geral, pagina, lembra a aba e mostra vazio em Seguindo", async ({ page, context }) => {
  const violacoes: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) violacoes.push(m.text()); });

  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/feed/);

  // primeiro acesso: Geral, 20 por página, mais recente primeiro
  await expect(page.getByRole("tab", { name: "Geral" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("article")).toHaveCount(20);
  await expect(page.getByRole("article").first()).toContainText("E2E seed 25");
  await page.getByRole("button", { name: "Ver mais" }).click();
  await expect(page.getByRole("article")).toHaveCount(25);
  await expect(page.getByRole("button", { name: "Ver mais" })).toHaveCount(0);
  await expect(page.getByRole("article").last()).toContainText("E2E seed 01");

  // Seguindo: não segue ninguém, então vazio com caminho para o geral
  await page.getByRole("tab", { name: "Seguindo" }).click();
  await expect(page).toHaveURL(/tab=seguindo/);
  await expect(page.getByRole("heading", { name: "Nada por aqui ainda" })).toBeVisible();

  // a última aba usada fica guardada neste aparelho (cookie HttpOnly), sem ?tab=
  await page.goto("/feed");
  await expect(page.getByRole("tab", { name: "Seguindo" })).toHaveAttribute("aria-selected", "true");
  const aba = (await context.cookies()).find((c) => c.name === "aba_feed");
  expect(aba?.httpOnly).toBe(true);
  expect(aba?.sameSite).toBe("Lax");

  // valor inválido na URL não quebra: cai na aba lembrada
  await page.goto("/feed?tab=%27%3Cscript%3E");
  await expect(page.getByRole("tablist", { name: "Feed" })).toBeVisible();

  expect(violacoes).toEqual([]);
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar/);
});

async function entrar(page: Page) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/feed/);
}

// Publicar (fatia 3c): texto, contador por pontos de código, até 4 imagens, alt, EXIF removido, imagem servida por URL assinada.
test("publicar: contador, limites, imagem com alt e EXIF removido", async ({ page }) => {
  const violacoes: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) violacoes.push(m.text()); });
  await entrar(page);
  await page.getByRole("link", { name: "Novo post" }).click();
  await expect(page).toHaveURL(/\/publicar/);

  const texto = page.getByLabel("O que você quer compartilhar?");
  const publicar = page.getByRole("button", { name: "Publicar" });
  await expect(publicar).toBeDisabled();

  await texto.fill("😀".repeat(280));
  await expect(page.getByText("280/280")).toBeVisible();
  await expect(publicar).toBeEnabled();
  await texto.fill("a".repeat(281));
  await expect(page.getByText(/acima do limite/)).toBeVisible();
  await expect(publicar).toBeDisabled();

  // arquivo que diz ser PNG mas não é imagem: recusado no navegador, sem travar a tela
  await page.locator("#publicar-imagens").setInputFiles({ name: "falso.png", mimeType: "image/png", buffer: Buffer.from("não sou imagem") });
  await expect(page.getByRole("alert").filter({ hasText: /Não foi possível ler/ })).toBeVisible();

  // imagem real, grande, com EXIF (inclui direitos autorais) e orientação
  const foto = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 30, g: 120, b: 200 } } })
    .withMetadata({ exif: { IFD0: { Copyright: "segredo-exif-e2e" } } })
    .jpeg()
    .toBuffer();
  await page.locator("#publicar-imagens").setInputFiles({ name: "foto.jpg", mimeType: "image/jpeg", buffer: foto });
  await expect(page.getByRole("img", { name: "Prévia da imagem 1" })).toBeVisible();
  await page.getByLabel(/Texto alternativo da imagem 1/).fill("Retângulo azul de teste");

  // no máximo 4
  const outras = [1, 2, 3, 4].map((i) => ({ name: `f${i}.jpg`, mimeType: "image/jpeg", buffer: foto }));
  await page.locator("#publicar-imagens").setInputFiles(outras);
  await expect(page.getByText("No máximo 4 imagens por publicação.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Imagens do post" }).getByRole("listitem")).toHaveCount(4);
  await page.getByRole("button", { name: "Remover imagem 4" }).click();
  await page.getByRole("button", { name: "Remover imagem 3" }).click();
  await page.getByRole("button", { name: "Remover imagem 2" }).click();
  await expect(page.getByRole("list", { name: "Imagens do post" }).getByRole("listitem")).toHaveCount(1);

  await texto.fill("Meu primeiro post com imagem 📷");
  await publicar.click();
  await expect(page).toHaveURL(/\/feed/);

  const post = page.getByRole("article").first();
  await expect(post).toContainText("Meu primeiro post com imagem 📷");
  const img = post.getByRole("img", { name: "Retângulo azul de teste" });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);

  // o arquivo guardado: WebP, até 1600 px, sem EXIF
  const src = await img.getAttribute("src");
  expect(src).toContain("/storage/v1/object/sign/posts/");
  const bytes = Buffer.from(await (await page.request.get(src!)).body());
  const meta = await sharp(bytes).metadata();
  expect(meta.format).toBe("webp");
  expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBeLessThanOrEqual(1600);
  expect(meta.exif).toBeUndefined();
  expect(bytes.includes(Buffer.from("segredo-exif-e2e"))).toBe(false);

  expect(violacoes).toEqual([]);
  await page.getByRole("button", { name: "Sair" }).click();
});

// Acessibilidade (WCAG 2.2 AA) das telas reais, em celular e desktop. bypassCSP só aqui, para injetar o axe.
test.describe("acessibilidade das telas autenticadas", () => {
  test.use({ bypassCSP: true });
  for (const [nome, largura, altura] of [["celular", 390, 844], ["desktop", 1280, 800]] as const) {
    test(`axe: feed e publicar (${nome})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      await entrar(page);
      for (const rota of ["/feed", "/publicar"]) {
        await page.goto(rota);
        await expect(page.getByRole("main")).toBeVisible();
        await page.addScriptTag({ path: axePath });
        const resultado = await page.evaluate(async () => {
          // @ts-expect-error axe é injetado na página
          const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
          return r.violations.map((v: { id: string; nodes: Array<{ target: unknown }> }) => `${v.id}: ${v.nodes.map((n) => JSON.stringify(n.target)).join(" | ")}`);
        });
        expect(resultado, `${rota} (${nome})`).toEqual([]);
        if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${rota.slice(1)}-${nome}.png`, fullPage: true });
      }
      await page.getByRole("button", { name: "Sair" }).click();
    });
  }
});
