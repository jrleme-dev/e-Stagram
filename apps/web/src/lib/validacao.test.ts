import test from "node:test";
import assert from "node:assert/strict";
import { emailValido, usuarioValido, senhaValida, codigoTotpValido, normalizarUsuario, nomeValido, tokenRecuperacaoValido } from "./validacao.ts";

test("usuario", () => {
  for (const ok of ["junior.leme", "ab_", "a_b", "bob.silva_1", "a".repeat(30)]) assert.ok(usuarioValido(ok), ok);
  for (const ruim of ["ab", ".bob", "bob.", "a..b", "Bob", "bob silva", "a".repeat(31), "bob@x", ""]) assert.ok(!usuarioValido(ruim), ruim);
  assert.equal(normalizarUsuario("  @Junior.Leme "), "junior.leme");
});

test("email", () => {
  assert.ok(emailValido("a@b.co"));
  for (const ruim of ["", "a@b", "a b@c.com", "@c.com", "a@@c.com"]) assert.ok(!emailValido(ruim), ruim);
});

test("senha e totp e nome", () => {
  assert.ok(senhaValida("12345678"));
  assert.ok(!senhaValida("1234567"));
  assert.ok(!senhaValida("a".repeat(73)));
  assert.ok(!senhaValida(undefined));
  assert.ok(codigoTotpValido("012345"));
  for (const ruim of ["12345", "1234567", "12345a", " 12345", undefined]) assert.ok(!codigoTotpValido(ruim), String(ruim));
  assert.ok(nomeValido("Ana") && !nomeValido("   ") && !nomeValido("a".repeat(61)));
});

test("tokenRecuperacaoValido aceita só token_hash plausível", () => {
  assert.equal(tokenRecuperacaoValido("a".repeat(32)), true);
  assert.equal(tokenRecuperacaoValido("abc_DEF-123456789012"), true);
  for (const ruim of ["", "curto", "a".repeat(129), "../../etc/passwd" + "a".repeat(20), "a b".repeat(10), "x".repeat(20) + "\n", null, undefined, 42]) {
    assert.equal(tokenRecuperacaoValido(ruim), false, String(ruim));
  }
});

test("identificadorDeLogin: e-mail, @usuário com ou sem @, e o resto é recusado", async () => {
  const { identificadorDeLogin } = await import("./validacao.ts");
  assert.deepEqual(identificadorDeLogin("  Ana@Exemplo.com "), { tipo: "email", valor: "ana@exemplo.com" });
  assert.deepEqual(identificadorDeLogin("@Ana.Bia_1"), { tipo: "usuario", valor: "ana.bia_1" });
  assert.deepEqual(identificadorDeLogin("ana"), { tipo: "usuario", valor: "ana" });
  for (const ruim of ["", "   ", "a", "ana bia", "ana@", "@@ana", "ana..bia", ".ana", "ana.", "x".repeat(31), "ana@exemplo", null, undefined, 42]) {
    assert.equal(identificadorDeLogin(ruim), null, String(ruim));
  }
});
