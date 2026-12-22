import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { base64urlParaBytes, bytesParaBase64url, dadosAssinaturaValidos, endpointPermitido, preferenciasValidas } from "./validacao.ts";

const FCM = "https://fcm.googleapis.com/fcm/send/dQw4w9WgXcQ:APA91bHun4MxP5egoKMwt2KZFBaFUH-1RYqx";

test("aceita só serviços de push conhecidos", () => {
  assert.ok(endpointPermitido(FCM));
  assert.ok(endpointPermitido("https://fcm.googleapis.com/wp/dQw4w9WgXcQ:APA91bHun4MxP5egoKMwt2KZFBaFUH"));
  assert.ok(endpointPermitido("https://updates.push.services.mozilla.com/wpush/v2/gAAAAABk-exemplo-exemplo-exemplo"));
  assert.ok(endpointPermitido("https://web.push.apple.com/QGg2-exemplo-exemplo-exemplo-exemplo-exemplo"));
  assert.ok(endpointPermitido("https://db5p.notify.windows.com/w/?token=BQYAAAD-exemplo-exemplo-exemplo"));
});

test("recusa SSRF: host de fora, http, usuário@host, subdomínio falso, caminho vazio, tamanho", () => {
  for (const ruim of [
    "http://fcm.googleapis.com/fcm/send/abcdefghijklmnopqrstuvwxyz0123456789",
    "https://evil.example/fcm/send/abcdefghijklmnopqrstuvwxyz0123456789",
    "https://fcm.googleapis.com@evil.example/abcdefghijklmnopqrstuvwxyz0123456789",
    "https://fcm.googleapis.com.evil.example/fcm/send/abcdefghijklmnopqrstuvwxyz0123",
    "https://evilfcm.googleapis.com/fcm/send/abcdefghijklmnopqrstuvwxyz0123456789",
    "https://169.254.169.254/latest/meta-data/abcdefghijklmnopqrstuvwxyz0123456789",
    "https://localhost/abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnop",
    "https://fcm.googleapis.com",
    "https://fcm.googleapis.com/\nX-Injetado: 1abcdefghijklmnopqrstuvwxyz0123456789",
    "https://fcm.googleapis.com/" + "a".repeat(700),
    "", null, undefined, 42, {},
  ]) assert.equal(endpointPermitido(ruim as string), false, String(ruim).slice(0, 60));
});

test("assinatura completa e preferências", () => {
  const p256dh = "B" + "A".repeat(86);
  assert.ok(dadosAssinaturaValidos({ endpoint: FCM, p256dh, auth: "A".repeat(22) }));
  assert.equal(dadosAssinaturaValidos({ endpoint: FCM, p256dh: "curta", auth: "A".repeat(22) }), false);
  assert.equal(dadosAssinaturaValidos({ endpoint: FCM, p256dh, auth: "com espaço!!" }), false);
  assert.equal(dadosAssinaturaValidos(null), false);
  assert.ok(preferenciasValidas({ seguidor: true, curtida: false, comentario: true, instant: true, mencao: true, mensagem: true, evento: true }));
  assert.equal(preferenciasValidas({ seguidor: true, curtida: "sim", comentario: true, instant: true, mencao: true, mensagem: true, evento: true }), false);
  assert.equal(preferenciasValidas({ seguidor: true, curtida: true, comentario: true, instant: true, mencao: true, mensagem: true }), false);
  assert.equal(preferenciasValidas({ seguidor: true }), false);
});

test("base64url ida e volta (chave VAPID de 65 bytes)", () => {
  const bytes = new Uint8Array(65).map((_, i) => (i * 37 + 4) % 256);
  const s = bytesParaBase64url(bytes.buffer);
  assert.match(s, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual([...base64urlParaBytes(s)], [...bytes]);
  assert.equal(bytesParaBase64url(null), "");
});

// O service worker é um arquivo clássico (sem exports): extrai e roda só a função que decide o destino do clique.
test("service worker: caminhoSeguro só aceita caminhos internos", () => {
  const fonte = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");
  const trecho = fonte.match(/function caminhoSeguro\(u\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(trecho, "função encontrada no sw.js");
  const ctx: { caminhoSeguro?: (u: unknown) => string } = {};
  vm.runInNewContext(trecho + "; this.caminhoSeguro = caminhoSeguro;", ctx);
  const f = ctx.caminhoSeguro!;
  assert.equal(f("/post/123"), "/post/123");
  assert.equal(f("/u/ana.silva"), "/u/ana.silva");
  for (const ruim of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/a\nb", "x".repeat(300), null, undefined, 7]) {
    assert.equal(f(ruim), "/notificacoes", String(ruim).slice(0, 30));
  }
});
