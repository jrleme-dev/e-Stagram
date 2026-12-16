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
// E2E_SENHA fixa + E2E_JA_CADASTRADO=1 permitem repetir a suíte sem criar outro convite (pula só a criação da conta).
const SENHA = process.env.E2E_SENHA || "Senha-de-teste-" + Math.random().toString(36).slice(2, 10);
const JA_CADASTRADO = process.env.E2E_JA_CADASTRADO === "1";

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
  test.skip(JA_CADASTRADO, "conta de teste já criada nesta bateria");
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

  // não deixa rastro: a suíte pode ser repetida
  await post.getByRole("button", { name: "Excluir este post" }).click();
  await page.getByRole("dialog", { name: "Excluir este post?" }).getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText("Meu primeiro post com imagem 📷")).toHaveCount(0);
  await page.getByRole("button", { name: "Sair" }).click();
});

// Acessibilidade (WCAG 2.2 AA) das telas reais, em celular e desktop. bypassCSP só aqui, para injetar o axe.
test.describe("acessibilidade das telas autenticadas", () => {
  test.use({ bypassCSP: true });
  for (const [nome, largura, altura] of [["celular", 390, 844], ["desktop", 1280, 800]] as const) {
    test(`axe: feed e publicar (${nome})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: altura });
      await entrar(page);
      await page.goto("/feed");
      await page.getByRole("article").filter({ hasText: "E2E seed 25" }).getByRole("link", { name: /agora|há/ }).click();
      await expect(page).toHaveURL(/\/post\//);
      const detalhe = new URL(page.url()).pathname;
      for (const rota of ["/feed", "/publicar", "/perfil", detalhe, "/pessoas", "/pessoas?q=Junior", "/notificacoes", "/u/junior.leme/seguidores", "/configuracoes", "/offline"]) {
        await page.goto(rota);
        await expect(page.getByRole("main")).toBeVisible();
        await page.waitForLoadState("networkidle");
        await page.addScriptTag({ path: axePath });
        const resultado = await page.evaluate(async () => {
          // @ts-expect-error axe é injetado na página
          const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
          return r.violations.map((v: { id: string; nodes: Array<{ target: unknown }> }) => `${v.id}: ${v.nodes.map((n) => JSON.stringify(n.target)).join(" | ")}`);
        });
        expect(resultado, `${rota} (${nome})`).toEqual([]);
        if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${rota.slice(1).replace(/[^a-z0-9]+/gi, "-")}-${nome}.png`, fullPage: true });
      }
      await page.goto("/feed"); // /offline é pública e não tem o menu da conta
      await page.getByRole("button", { name: "Sair" }).click();
    });
  }
});

// Perfil, seguir, detalhe, editar e excluir (fatia 3d).
test("perfil: seguir/deixar de seguir, detalhe do post e rotas inválidas", async ({ page }) => {
  await entrar(page);

  // do feed para o perfil de outra pessoa (autora dos posts de teste)
  await page.getByRole("link", { name: /Pessoa de Teste|@junior/ }).first().waitFor();
  const primeiro = page.getByRole("article").filter({ hasText: "E2E seed 25" });
  await primeiro.getByRole("link", { name: /@/ }).click();
  await expect(page).toHaveURL(/\/u\//);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("0 seguidores")).toBeVisible();

  const seguir = page.getByRole("button", { name: /^Seguir / });
  await seguir.click();
  await expect(page.getByRole("button", { name: /^Deixar de seguir / })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByText("1 seguidor", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("article")).not.toHaveCount(0);

  // com alguém seguido, a aba Seguindo passa a ter posts
  await page.goto("/feed?tab=seguindo");
  await expect(page.getByRole("article").filter({ hasText: "E2E seed 25" })).toBeVisible();

  // detalhe do post: sem editar/excluir em post alheio
  await page.getByRole("article").filter({ hasText: "E2E seed 25" }).getByRole("link", { name: /agora|há/ }).click();
  await expect(page).toHaveURL(/\/post\/[0-9a-f-]{36}/);
  await expect(page.getByRole("article")).toContainText("E2E seed 25");
  await expect(page.getByRole("button", { name: "Editar este post" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Excluir este post" })).toHaveCount(0);

  // deixar de seguir
  await page.goBack();
  await page.goBack();
  await page.getByRole("button", { name: /^Deixar de seguir / }).click();
  await expect(page.getByRole("button", { name: /^Seguir / })).toHaveAttribute("aria-pressed", "false");

  // meu perfil: sem botão de seguir; entradas inválidas viram 404 e não vazam nada
  await page.goto("/perfil");
  await expect(page).toHaveURL(new RegExp(`/u/${USUARIO.replace(".", "\\.")}$`));
  await expect(page.getByRole("button", { name: /^Seguir / })).toHaveCount(0);
  for (const ruim of ["/u/x%27--", "/u/%3Cscript%3E", "/u/nao.existe.mesmo", "/post/nao-e-uuid", "/post/00000000-0000-0000-0000-000000000000"]) {
    await page.goto(ruim);
    // a resposta é enviada em streaming (com esqueleto de carregamento), então o que vale é o conteúdo
    await expect(page.getByRole("heading", { name: "Página não encontrada" }), ruim).toBeVisible();
    await expect(page.getByRole("article"), ruim).toHaveCount(0);
  }
  await page.getByRole("button", { name: "Sair" }).click();
});

test("editar e excluir o próprio post", async ({ page }) => {
  await entrar(page);
  await page.goto("/publicar");
  await page.getByLabel("O que você quer compartilhar?").fill("Post para editar e excluir");
  await page.getByRole("button", { name: "Publicar" }).click();
  await expect(page).toHaveURL(/\/feed/);

  const post = page.getByRole("article").filter({ hasText: "Post para editar e excluir" });
  await expect(post).toBeVisible();
  await expect(post).not.toContainText("· editado");

  await post.getByRole("button", { name: "Editar este post" }).click();
  const dialogo = page.getByRole("dialog", { name: "Editar post" });
  await dialogo.getByLabel("Texto do post").fill("a".repeat(281));
  await expect(dialogo.getByText(/acima do limite/)).toBeVisible();
  await expect(dialogo.getByRole("button", { name: "Salvar" })).toBeDisabled();
  await dialogo.getByLabel("Texto do post").fill("Texto corrigido ✏️");
  await dialogo.getByRole("button", { name: "Salvar" }).click();
  const editado = page.getByRole("article").filter({ hasText: "Texto corrigido ✏️" });
  await expect(editado).toBeVisible();
  await expect(editado).toContainText("· editado");

  // excluir pede confirmação; cancelar não apaga
  await editado.getByRole("button", { name: "Excluir este post" }).click();
  const confirmar = page.getByRole("dialog", { name: "Excluir este post?" });
  await confirmar.getByRole("button", { name: "Cancelar" }).click();
  await expect(editado).toBeVisible();
  await editado.getByRole("button", { name: "Excluir este post" }).click();
  await page.getByRole("dialog", { name: "Excluir este post?" }).getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText("Texto corrigido ✏️")).toHaveCount(0);

  await page.getByRole("button", { name: "Sair" }).click();
});

// Interações (fatia 4): curtir, comentar, diretório de pessoas e notificações.
const ADMIN_NOME = "Junior Leme";
const BUSCA = { name: "Buscar por nome ou @usuário" } as const;

test("curtir e comentar: otimista, persistente, validado e sem HTML", async ({ page }) => {
  await entrar(page);
  const post = () => page.getByRole("article").filter({ hasText: "E2E seed 25" });
  await expect(post()).toBeVisible();

  // a ação do servidor termina depois da UI otimista: espera a resposta antes de recarregar
  const acaoConcluida = () => page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/feed"));
  // se uma execução anterior interrompida deixou a curtida, desfaz antes de começar
  const sobra = post().getByRole("button", { name: "Descurtir, 1 curtidas" });
  if (await sobra.isVisible()) {
    const espera = acaoConcluida();
    await sobra.click();
    await espera;
    await page.reload();
  }

  let espera = acaoConcluida();
  await post().getByRole("button", { name: "Curtir, 0 curtidas" }).click();
  await expect(post().getByRole("button", { name: "Descurtir, 1 curtidas" })).toHaveAttribute("aria-pressed", "true");
  await espera;
  await page.reload();
  await expect(post().getByRole("button", { name: "Descurtir, 1 curtidas" })).toBeVisible();
  espera = acaoConcluida();
  await post().getByRole("button", { name: "Descurtir, 1 curtidas" }).click();
  await expect(post().getByRole("button", { name: "Curtir, 0 curtidas" })).toHaveAttribute("aria-pressed", "false");
  await espera;
  await page.reload();
  await expect(post().getByRole("button", { name: "Curtir, 0 curtidas" })).toBeVisible();

  // comentários no detalhe do post
  await post().getByRole("link", { name: /0 comentários/ }).click();
  await expect(page).toHaveURL(/\/post\/[0-9a-f-]{36}#comentarios/);
  await expect(page.getByText("Nenhum comentário ainda")).toBeVisible();
  const campo = page.getByLabel("Escreva um comentário");
  const enviar = page.getByRole("button", { name: "Comentar" });
  await expect(enviar).toBeDisabled();
  await campo.fill("x".repeat(501));
  await expect(page.getByText("501/500 · acima do limite")).toBeVisible();
  await expect(enviar).toBeDisabled();
  await campo.fill("😀".repeat(500));
  await expect(page.getByText("500/500")).toBeVisible();
  await expect(enviar).toBeEnabled();

  await campo.fill("<b>oi</b> <img src=x onerror=alert(1)>\nsegunda linha");
  await enviar.click();
  const item = page.getByRole("listitem").filter({ hasText: "segunda linha" });
  await expect(item).toBeVisible();
  await expect(item).toContainText("<b>oi</b>");
  await expect(page.locator("main img[src='x']")).toHaveCount(0);
  await expect(campo).toHaveValue("");

  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "segunda linha" })).toBeVisible();
  await expect(page.getByRole("article").getByRole("link", { name: /1 comentários/ })).toBeVisible();

  // excluir o próprio comentário pede confirmação
  await page.getByRole("button", { name: "Excluir meu comentário" }).click();
  await page.getByRole("dialog", { name: "Excluir este comentário?" }).getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "segunda linha" })).toBeVisible();
  await page.getByRole("button", { name: "Excluir meu comentário" }).click();
  await page.getByRole("dialog", { name: "Excluir este comentário?" }).getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText("Nenhum comentário ainda")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Nenhum comentário ainda")).toBeVisible();
  await page.getByRole("button", { name: "Sair" }).click();
});

test("pessoas: busca, curingas, seguir pelo diretório e lista de seguidores", async ({ page }) => {
  await entrar(page);

  // a busca do cabeçalho leva ao diretório
  const cabecalho = page.getByRole("searchbox", BUSCA).first();
  await cabecalho.fill("junior");
  await cabecalho.press("Enter");
  await expect(page).toHaveURL(/\/pessoas\?q=junior/);
  const linha = page.getByRole("listitem").filter({ hasText: ADMIN_NOME });
  await expect(linha).toBeVisible();
  await expect(linha).toContainText("@junior.leme");

  // curinga não vira "tudo"; a própria pessoa não aparece; o e-mail nunca é mostrado nem buscável
  for (const q of ["%", "_", "zzzz-nao-existe", EMAIL]) {
    await page.goto(`/pessoas?q=${encodeURIComponent(q)}`);
    await expect(page.getByRole("heading", { name: "Ninguém encontrado" }), q).toBeVisible();
  }
  await page.goto("/pessoas?q=" + encodeURIComponent(USUARIO));
  await expect(page.getByRole("heading", { name: "Ninguém encontrado" })).toBeVisible();
  await page.goto("/pessoas");
  await expect(page.getByText(EMAIL)).toHaveCount(0);

  // seguir pelo diretório e conferir nas listas
  await page.goto("/pessoas?q=junior");
  await page.getByRole("button", { name: `Seguir ${ADMIN_NOME}` }).click();
  await expect(page.getByRole("button", { name: `Deixar de seguir ${ADMIN_NOME}` })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/u/junior.leme/seguidores");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Seguidores de");
  await expect(page.getByRole("listitem").filter({ hasText: "Pessoa de Teste" })).toBeVisible();
  await page.goto(`/u/${USUARIO}/seguindo`);
  await expect(page.getByRole("listitem").filter({ hasText: ADMIN_NOME })).toBeVisible();
  await page.getByRole("button", { name: `Deixar de seguir ${ADMIN_NOME}` }).click();
  await expect(page.getByRole("button", { name: `Seguir ${ADMIN_NOME}` })).toBeVisible();

  // os contadores do perfil levam às listas; perfil inexistente e tipo inválido viram 404
  await page.goto("/u/junior.leme");
  await page.getByRole("link", { name: /seguidor/ }).click();
  await expect(page).toHaveURL(/\/u\/junior\.leme\/seguidores/);
  await page.goto("/u/nao.existe.mesmo/seguidores");
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await page.getByRole("button", { name: "Sair" }).click();
});

// Precisa de notificações semeadas para a conta de teste (inseridas no banco antes desta execução).
test("notificações: lista, não lidas no sino e marcar tudo como lido", async ({ page }) => {
  test.skip(process.env.E2E_NOTIFICACOES !== "1", "defina E2E_NOTIFICACOES=1 depois de semear as notificações");
  await entrar(page);
  const sino = page.getByRole("link", { name: /Notificações/ }).first();
  await expect(sino).toContainText(/2 notificações não lidas/);
  await sino.click();
  await expect(page).toHaveURL(/\/notificacoes/);
  await expect(page.getByText("Junior Leme começou a seguir você")).toBeVisible();
  await expect(page.getByText("Aviso de teste do E2E")).toBeVisible();
  await expect(page.getByText("(não lida)")).toHaveCount(2);

  await page.getByRole("button", { name: "Marcar tudo como lido" }).click();
  await expect(page.getByText("(não lida)")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Marcar tudo como lido" })).toBeDisabled();
  await expect(page.getByRole("link", { name: /Notificações/ }).first()).not.toContainText(/não lidas/);
  await page.reload();
  await expect(page.getByText("Aviso de teste do E2E")).toBeVisible();
  await expect(page.getByText("(não lida)")).toHaveCount(0);

  await page.getByRole("link", { name: /Junior Leme começou a seguir você/ }).click();
  await expect(page).toHaveURL(/\/u\/junior\.leme/);
  await page.getByRole("button", { name: "Sair" }).click();
});

// Governança (fatia 5): denunciar post e perfil, sem botão no que é meu, e a área admin fechada para membros.
test.describe("denunciar", () => {
  test.use({ bypassCSP: true });
  test("denunciar post e perfil; membro não acessa a administração", async ({ page }) => {
    await entrar(page);
    const post = page.getByRole("article").filter({ hasText: "E2E seed 24" });
    await expect(post).toBeVisible();
    await post.getByRole("button", { name: "Denunciar este post" }).click();
    const dialogo = page.getByRole("dialog", { name: "Denunciar este post" });
    await expect(dialogo).toBeVisible();
    const enviar = dialogo.getByRole("button", { name: "Enviar denúncia" });
    await expect(enviar).toBeDisabled();
    await dialogo.getByLabel("Spam ou propaganda").check();
    await dialogo.getByLabel(/Quer acrescentar algo/).fill("x".repeat(301));
    await expect(dialogo.getByText("301/300 · acima do limite")).toBeVisible();
    await expect(enviar).toBeDisabled();
    await dialogo.getByLabel(/Quer acrescentar algo/).fill("<b>teste</b> do E2E");
    await expect(enviar).toBeEnabled();

    // o diálogo aberto não pode ter violação de acessibilidade
    await page.addScriptTag({ path: axePath });
    const violacoes = await page.evaluate(async () => {
      // @ts-expect-error axe é injetado na página
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
      return r.violations.map((v: { id: string; nodes: Array<{ target: unknown }> }) => `${v.id}: ${v.nodes.map((n) => JSON.stringify(n.target)).join(" | ")}`);
    });
    expect(violacoes).toEqual([]);

    await enviar.click();
    await expect(page.getByRole("dialog", { name: "Denúncia enviada" })).toBeVisible();
    await page.getByRole("dialog", { name: "Denúncia enviada" }).getByRole("button", { name: "Fechar" }).last().click();

    // denunciar de novo o mesmo post é aceito sem duplicar (o banco trata)
    await post.getByRole("button", { name: "Denunciar este post" }).click();
    await page.getByRole("dialog", { name: "Denunciar este post" }).getByLabel("Assédio ou ofensa").check();
    await page.getByRole("dialog", { name: "Denunciar este post" }).getByRole("button", { name: "Enviar denúncia" }).click();
    await expect(page.getByRole("dialog", { name: "Denúncia enviada" })).toBeVisible();
    await page.getByRole("dialog", { name: "Denúncia enviada" }).getByRole("button", { name: "Fechar" }).last().click();

    // perfil de outra pessoa pode ser denunciado; o meu não tem o botão
    await page.goto("/u/junior.leme");
    await page.getByRole("button", { name: `Denunciar o perfil de ${ADMIN_NOME}` }).click();
    const perfil = page.getByRole("dialog", { name: "Denunciar este perfil" });
    await perfil.getByLabel("Outro motivo").check();
    await perfil.getByRole("button", { name: "Enviar denúncia" }).click();
    await expect(page.getByRole("dialog", { name: "Denúncia enviada" })).toBeVisible();
    await page.goto("/perfil");
    await page.waitForURL(/\/u\//);
    await expect(page.getByRole("button", { name: /^Denunciar/ })).toHaveCount(0);

    // área administrativa fechada para membro comum (o banco também nega)
    for (const rota of ["/admin/denuncias", "/admin/membros", "/admin/auditoria"]) {
      await page.goto(rota);
      await expect(page).not.toHaveURL(/\/admin\//);
    }
    await page.getByRole("button", { name: "Sair" }).click();
  });
});

// PWA e modo offline (fatia 6): instalável, service worker sem cache autenticado, último feed (só texto) offline.
test.describe("pwa e offline", () => {
  test("manifest, ícones e service worker públicos; app instalável; só estáticos em cache", async ({ page, context, request }) => {
    // públicos: o navegador os busca sem sessão
    const m = await request.get("/manifest.webmanifest");
    expect(m.status()).toBe(200);
    const manifesto = await m.json();
    expect(manifesto).toMatchObject({ display: "standalone", start_url: "/feed", lang: "pt-BR" });
    for (const i of manifesto.icons as Array<{ src: string }>) expect((await request.get(i.src)).status()).toBe(200);
    const sw = await request.get("/sw.js");
    expect(sw.status()).toBe(200);
    expect(sw.headers()["content-type"]).toMatch(/javascript/);
    expect((await request.get("/offline")).status()).toBe(200);
    // rotas privadas continuam fechadas
    expect((await request.get("/feed", { maxRedirects: 0 })).status()).toBe(307);

    await entrar(page);
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === "activated", null, { timeout: 15000 });
    await page.reload();

    // instalabilidade segundo o próprio Chrome
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    // "in-incognito" é do próprio Playwright (contexto sempre anônimo), não do app; qualquer outro erro reprova
    const reais = installabilityErrors.filter((e: { errorId: string }) => e.errorId !== "in-incognito");
    expect(reais, JSON.stringify(reais)).toEqual([]);

    // o cache só guarda arquivos estáticos e /offline: nunca HTML de feed, perfil, nem dados
    await page.goto("/perfil");
    await page.waitForURL(/\/u\//);
    const guardados = await page.evaluate(async () => {
      const r: string[] = [];
      for (const n of await caches.keys()) for (const req of await (await caches.open(n)).keys()) r.push(new URL(req.url).pathname);
      return r;
    });
    expect(guardados).toContain("/offline");
    for (const p of guardados) expect(p, p).toMatch(/^(\/offline|\/_next\/static\/.+|\/icons\/.+)$/);
    await page.getByRole("button", { name: "Sair" }).click();
  });

  test("offline: último feed salvo (só texto), escrita bloqueada e limpeza ao sair", async ({ page, context }) => {
    await entrar(page);
    await page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === "activated", null, { timeout: 15000 });
    await page.reload();
    await expect(page.getByRole("article").filter({ hasText: "E2E seed 25" })).toBeVisible();

    // o que fica no aparelho: texto e dados do post, sem URL de imagem e sem token
    const bruto = await page.evaluate(() => localStorage.getItem("estagram.feed.offline.v1"));
    expect(bruto).toBeTruthy();
    expect(bruto).toContain("E2E seed 25");
    expect(bruto).not.toMatch(/https?:|token|sb-|supabase|access_token/i);
    expect(JSON.parse(bruto as string).posts.length).toBeLessThanOrEqual(20);

    // cai a conexão com a página aberta: banner e botões de escrita desligados
    await context.setOffline(true);
    await expect(page.getByText(/Você está offline\. Dá para ler/)).toBeVisible();
    await expect(page.getByRole("article").first().getByRole("button", { name: /Curtir/ })).toBeDisabled();

    // abrir o feed sem conexão mostra o último feed salvo, sem erro de hidratação nem exceção na página
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !/Failed to load resource|net::ERR|Failed to fetch/i.test(m.text())) erros.push(m.text());
    });
    await page.goto("/feed").catch(() => undefined);
    await expect(page.getByRole("heading", { name: "Sem conexão" })).toBeVisible();
    await expect(page.getByText(/Exibindo o último feed salvo/)).toBeVisible();
    await expect(page.getByText("E2E seed 25")).toBeVisible();
    await expect(page.getByRole("button", { name: /Curtir|Publicar|Seguir|Comentar/ })).toHaveCount(0);
    await expect(page.locator("img")).toHaveCount(0);
    await page.waitForTimeout(1000);
    expect(erros, erros.join("\n")).toEqual([]);

    // sem nada salvo, estado específico
    await page.evaluate(() => localStorage.removeItem("estagram.feed.offline.v1"));
    await page.reload().catch(() => undefined);
    await expect(page.getByText("Nada salvo para mostrar offline")).toBeVisible();

    // salvo há mais de 24 h não aparece
    await page.evaluate(() => localStorage.setItem("estagram.feed.offline.v1", JSON.stringify({ v: 1, uid: "x", aba: "geral", salvoEm: Date.now() - 25 * 3600 * 1000, posts: [] })));
    await page.reload().catch(() => undefined);
    await expect(page.getByText("Nada salvo para mostrar offline")).toBeVisible();

    // volta a conexão e confirma que sair apaga o que foi salvo
    await context.setOffline(false);
    await page.goto("/feed");
    await expect(page.getByRole("article").first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("estagram.feed.offline.v1"))).toBeTruthy();
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page).toHaveURL(/\/entrar/);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("estagram.feed.offline.v1"))).toBeNull();
  });
});

// Exclusão da própria conta (imediata, com senha). Apaga a conta de teste: rode por último e só com E2E_EXCLUIR=1.
test("excluir minha conta: confirma com senha e encerra tudo", async ({ page }) => {
  test.skip(process.env.E2E_EXCLUIR !== "1", "defina E2E_EXCLUIR=1 (apaga a conta de teste)");
  await entrar(page);
  await page.goto("/configuracoes");
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  const dialogo = page.getByRole("dialog", { name: "Excluir minha conta?" });
  await dialogo.getByLabel("Sua senha").fill(SENHA + "errada");
  await dialogo.getByRole("checkbox").check();
  await dialogo.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(dialogo.getByText("Senha incorreta.")).toBeVisible();
  // o formulário é limpo depois de cada envio: a senha e a confirmação precisam ser dadas de novo
  await dialogo.getByLabel("Sua senha").fill(SENHA);
  await dialogo.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(dialogo.getByText("Marque a confirmação para continuar.")).toBeVisible();
  await dialogo.getByLabel("Sua senha").fill(SENHA);
  await dialogo.getByRole("checkbox").check();
  await dialogo.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(page).toHaveURL(/\/entrar\?excluida=1/);
  await expect(page.getByText("Sua conta foi excluída por completo.")).toBeVisible();

  // a conta não existe mais: o login falha com a mensagem genérica de sempre
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Senha", { exact: true }).fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
});
