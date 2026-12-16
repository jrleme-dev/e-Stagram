import assert from "node:assert/strict";
import { test } from "node:test";
import { caminhoSeguro, validarTicket } from "./tipos.ts";

const base = { tipo: "bug", titulo: "  Erro   ao publicar ", descricao: "Aparece um erro com quatro imagens" };

test("normaliza o título e aceita caminho interno", () => {
  const r = validarTicket({ ...base, pagina: "/feed" });
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.dados.titulo, "Erro ao publicar"); assert.equal(r.dados.pagina, "/feed"); }
});

test("descarta página que não é caminho interno simples", () => {
  assert.equal(caminhoSeguro("https://evil.example/x"), undefined);
  assert.equal(caminhoSeguro("//evil.example"), undefined);
  assert.equal(caminhoSeguro("/feed?token=1"), undefined);
  assert.equal(caminhoSeguro("/" + "a".repeat(200)), undefined);
  assert.equal(caminhoSeguro(42), undefined);
});

test("recusa tipo, tamanhos e caracteres de controle inválidos", () => {
  assert.equal(validarTicket({ ...base, tipo: "outro" }).ok, false);
  assert.equal(validarTicket({ ...base, titulo: "ab" }).ok, false);
  assert.equal(validarTicket({ ...base, titulo: "x".repeat(101) }).ok, false);
  assert.equal(validarTicket({ ...base, descricao: "curta" }).ok, false);
  assert.equal(validarTicket({ ...base, descricao: "x".repeat(2001) }).ok, false);
  assert.equal(validarTicket({ ...base, descricao: "texto com controle \u0007 aqui" }).ok, false);
  assert.equal(validarTicket({ ...base, titulo: 5 }).ok, false);
});
