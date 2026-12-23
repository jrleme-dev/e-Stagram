import test from "node:test";
import assert from "node:assert/strict";
import { juntarPermissoes, mensagemConcessao } from "./logica.ts";

const ana = { perfilId: "a", usuario: "ana", nome: "Ana", concedidoEm: "2026-12-20T10:00:00Z" };
const bia = { perfilId: "b", usuario: "bia", nome: "Beatriz", concedidoEm: "2026-12-21T10:00:00Z" };
const alvaro = { perfilId: "c", usuario: "alvaro", nome: "Álvaro", concedidoEm: "2026-12-22T10:00:00Z" };

test("juntar: uma linha por pessoa, com as duas permissões e a ordem por nome sem acento", () => {
  const r = juntarPermissoes([bia, ana], [alvaro, { ...ana, concedidoEm: "2026-12-23T09:00:00Z" }]);
  assert.deepEqual(r.map((p) => p.usuario), ["alvaro", "ana", "bia"]);
  assert.deepEqual(r[1].desde, { eventos: "2026-12-20T10:00:00Z", agenda: "2026-12-23T09:00:00Z" });
  assert.deepEqual(Object.keys(r[0].desde), ["agenda"]);
  assert.deepEqual(Object.keys(r[2].desde), ["eventos"]);
});

test("juntar: listas vazias dão lista vazia", () => {
  assert.deepEqual(juntarPermissoes([], []), []);
});

test("mensagem de concessão: sucesso, nada marcado, falha total e falha parcial", () => {
  assert.deepEqual(mensagemConcessao(["eventos"], [{ ok: true }]), { ok: true, texto: "Permissão concedida." });
  assert.deepEqual(mensagemConcessao(["eventos", "agenda"], [{ ok: true }, { ok: true }]), { ok: true, texto: "Permissões concedidas." });
  assert.equal(mensagemConcessao([], []).ok, false);
  assert.equal(mensagemConcessao(["agenda"], [{ ok: false, motivo: "nao_encontrado" }]).texto, "Não há membro ativo com esse @usuário.");
  assert.equal(mensagemConcessao(["agenda"], [{ ok: false, motivo: "invalido" }]).texto, "Informe um @usuário válido.");
  const parcial = mensagemConcessao(["eventos", "agenda"], [{ ok: true }, { ok: false, motivo: "indisponivel" }]);
  assert.equal(parcial.ok, false);
  assert.match(parcial.texto, /Uma das permissões foi concedida/);
});
