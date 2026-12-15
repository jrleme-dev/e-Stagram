import { test, expect } from "@playwright/test";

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
