import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const axePath = createRequire(pathToFileURL(process.cwd() + "/").href).resolve("axe-core/axe.min.js");

// Página de redefinição de senha (link do e-mail de recuperação). Não precisa de conta: usa tokens falsos.
// O caminho feliz (token real do e-mail) é conferido à mão: o Supabase só gera o token enviando o e-mail.
const TOKEN_FALSO = "x".repeat(43);

test("sem token ou com token malformado: mensagem neutra e sem formulário", async ({ page }) => {
  for (const url of ["/redefinir-senha", "/redefinir-senha?token_hash=curto&type=recovery", `/redefinir-senha?token_hash=${TOKEN_FALSO}&type=signup`]) {
    await page.goto(url);
    await expect(page.getByRole("heading", { name: "Link indisponível" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Salvar nova senha" })).toHaveCount(0);
  }
});

test("token falso: o formulário aparece, o envio é recusado sem revelar detalhes e a página é acessível", async ({ page }) => {
  await page.goto(`/redefinir-senha?token_hash=${TOKEN_FALSO}&type=recovery`);
  await expect(page.getByRole("heading", { name: "Criar nova senha" })).toBeVisible();
  await page.addScriptTag({ path: axePath });
  const violacoes = await page.evaluate(async () => {
    // @ts-expect-error axe é injetado
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag22aa"] } });
    return r.violations.map((v: { id: string }) => v.id);
  });
  expect(violacoes).toEqual([]);

  await page.getByLabel("Nova senha", { exact: true }).fill("uma-senha-bem-longa-1");
  await page.getByLabel("Confirme a nova senha").fill("outra-senha-diferente");
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("A confirmação da senha não confere.");

  // O React limpa os campos de senha depois de cada envio: preencher de novo.
  await page.getByLabel("Nova senha", { exact: true }).fill("uma-senha-bem-longa-1");
  await page.getByLabel("Confirme a nova senha").fill("uma-senha-bem-longa-1");
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(page.locator("form [role=alert]")).toContainText("Este link não é válido ou expirou");
  await expect(page).toHaveURL(/redefinir-senha/);
});
