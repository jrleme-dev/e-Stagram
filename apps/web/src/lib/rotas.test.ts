import test from "node:test";
import assert from "node:assert/strict";
import { destinoSeguro, rotaPublica } from "./rotas.ts";

test("destinoSeguro aceita caminhos internos", () => {
  assert.equal(destinoSeguro("/feed"), "/feed");
  assert.equal(destinoSeguro("/pessoas?q=ana"), "/pessoas?q=ana");
});

test("destinoSeguro rejeita open redirect e formatos estranhos", () => {
  for (const ruim of [
    "//evil.com", "/\\evil.com", "https://evil.com", "http://evil.com/x", "javascript:alert(1)",
    "evil.com", "", null, undefined, "/%5Cevil.com/../..", "/a\nb", "/a\\b", "/" + "a".repeat(300),
  ]) {
    const r = destinoSeguro(ruim as string | null | undefined);
    assert.ok(r.startsWith("/") && !r.startsWith("//"), `inseguro: ${String(ruim)} -> ${r}`);
    if (typeof ruim === "string" && /^(\/\/|\/\\|https?:|javascript:|evil)/.test(ruim)) assert.equal(r, "/");
  }
});

test("destinoSeguro não manda de volta para telas de autenticação", () => {
  assert.equal(destinoSeguro("/entrar"), "/");
  assert.equal(destinoSeguro("/convite/abc"), "/");
});

test("rotaPublica", () => {
  assert.equal(rotaPublica("/entrar"), true);
  assert.equal(rotaPublica("/convite/token"), true);
  assert.equal(rotaPublica("/feed"), false);
  assert.equal(rotaPublica("/convitex"), false);
});

test("rotas do modo offline e da instalação são públicas, e nunca viram destino de redirecionamento", () => {
  for (const r of ["/offline", "/manifest.webmanifest", "/sw.js"]) {
    assert.equal(rotaPublica(r), true, r);
    assert.equal(destinoSeguro(r), "/", r);
  }
  assert.equal(rotaPublica("/offline/x"), false);
  assert.equal(rotaPublica("/feed"), false);
});

test("/esqueci-senha é pública (pedido de recuperação) e nunca vira destino de redirecionamento", () => {
  assert.equal(rotaPublica("/esqueci-senha"), true);
  assert.equal(destinoSeguro("/esqueci-senha"), "/");
  assert.equal(rotaPublica("/esqueci-senha/x"), false);
});

test("/redefinir-senha é pública (link do e-mail) e nunca vira destino de redirecionamento", () => {
  assert.equal(rotaPublica("/redefinir-senha"), true);
  assert.equal(destinoSeguro("/redefinir-senha?token_hash=x"), "/");
  assert.equal(rotaPublica("/redefinir-senha/x"), false);
});
