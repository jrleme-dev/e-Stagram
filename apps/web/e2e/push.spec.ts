import { test, expect, type Page } from "@playwright/test";
import { abrirSecao, desconectar } from "./util";
import { createRequire } from "node:module";
import { createECDH, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";

const axePath = createRequire(pathToFileURL(process.cwd() + "/").href).resolve("axe-core/axe.min.js");

// Push na web (fatia 9). Só roda com E2E_PUSH=1 e a conta de teste já criada (E2E_EMAIL, E2E_SENHA).
// O Chrome do ambiente de teste não alcança o serviço de push real, então o teste troca PushManager.subscribe por uma
// assinatura FALSA com chaves P-256 válidas e endpoint do FCM inexistente. Isso exercita a tela, o servidor e o banco;
// a entrega real em um aparelho é conferida à mão (docs/PRODUCAO.md).
const EMAIL = process.env.E2E_EMAIL ?? "";
const SENHA = process.env.E2E_SENHA ?? "";
test.skip(process.env.E2E_PUSH !== "1" || !EMAIL || !SENHA, "defina E2E_PUSH=1, E2E_EMAIL e E2E_SENHA");
test.describe.configure({ mode: "serial" });
test.use({ permissions: ["notifications"] });

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const CHAVES = { p256dh: [...ecdh.getPublicKey()], auth: [...randomBytes(16)] };
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/e2e-falso-" + randomBytes(24).toString("hex");

async function simularPush(page: Page) {
  await page.addInitScript(({ chaves, endpoint }) => {
    const w = window as unknown as { __sub: unknown };
    w.__sub = null;
    const bytes = (a: number[]) => new Uint8Array(a).buffer;
    const falsa = () => ({
      endpoint,
      getKey: (n: string) => bytes(n === "p256dh" ? chaves.p256dh : chaves.auth),
      unsubscribe: async () => {
        w.__sub = null;
        return true;
      },
    });
    PushManager.prototype.getSubscription = async () => (w.__sub as PushSubscription | null);
    PushManager.prototype.subscribe = async () => {
      w.__sub = falsa();
      return w.__sub as PushSubscription;
    };
  }, { chaves: CHAVES, endpoint: ENDPOINT });
}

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

test("a seção mostra desligado, liga neste aparelho e guarda as preferências", async ({ page }) => {
  await simularPush(page);
  await entrar(page);
  await page.goto("/configuracoes");
  await abrirSecao(page, "Notificações no aparelho");
  await expect(page.getByRole("heading", { name: "Notificações no aparelho" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Neste aparelho: desligadas" })).toBeVisible();
  await page.getByRole("button", { name: "Ligar notificações neste aparelho" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Neste aparelho: ligadas" })).toBeVisible();
  await expect(page.getByLabel("Curtidas nos seus posts")).toBeChecked();

  // Preferência é gravada no banco: desmarca, recarrega e continua desmarcada.
  await page.getByLabel("Curtidas nos seus posts").uncheck();
  await page.waitForTimeout(500);
  await simularPush(page); // a página recarregada perde a assinatura falsa; o banco ainda a tem
  await page.reload();
  await abrirSecao(page, "Notificações no aparelho");
  await page.getByRole("button", { name: "Ligar notificações neste aparelho" }).click();
  await expect(page.getByLabel("Curtidas nos seus posts")).not.toBeChecked();
  await page.getByLabel("Curtidas nos seus posts").check();
  await axe(page);
});

test("desligar neste aparelho; ligar de novo; sair tira o aparelho do banco", async ({ page }) => {
  await simularPush(page);
  await entrar(page);
  await page.goto("/configuracoes");
  await abrirSecao(page, "Notificações no aparelho");
  await page.getByRole("button", { name: "Ligar notificações neste aparelho" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Neste aparelho: ligadas" })).toBeVisible();
  await page.getByRole("button", { name: "Desligar notificações" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Neste aparelho: desligadas" })).toBeVisible();
  await page.getByRole("button", { name: "Ligar notificações neste aparelho" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Neste aparelho: ligadas" })).toBeVisible();

  // Sair: o aparelho é removido antes de encerrar a sessão.
  await desconectar(page);
  await expect(page).toHaveURL(/\/entrar/);
  await simularPush(page);
  await entrar(page);
  await page.goto("/configuracoes");
  await abrirSecao(page, "Notificações no aparelho");
  await expect(page.getByRole("status").filter({ hasText: "Neste aparelho: desligadas" })).toBeVisible();
});

test("deixa uma assinatura falsa registrada (para o teste do envio)", async ({ page }) => {
  test.skip(process.env.E2E_PUSH_DEIXAR !== "1", "E2E_PUSH_DEIXAR=1 só quando for testar o envio pela Edge Function");
  await simularPush(page);
  await entrar(page);
  await page.goto("/configuracoes");
  await abrirSecao(page, "Notificações no aparelho");
  await page.getByRole("button", { name: "Ligar notificações neste aparelho" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Neste aparelho: ligadas" })).toBeVisible();
});
