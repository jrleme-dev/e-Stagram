import test from "node:test";
import assert from "node:assert/strict";
import { mesclar } from "./mesclar.ts";
import type { ComentarioView } from "./tipos.ts";

const c = (id: string, texto = id): ComentarioView => ({ id, texto, autor: { nome: "A", usuario: "a" }, quando: "agora", quandoAbsoluto: "", meu: true, respostas: 0 });

test("mesclar: o comentário novo que já está no servidor não duplica", () => {
  const r = mesclar([c("1"), c("2", "do servidor")], [c("2", "local")]);
  assert.deepEqual(r.map((x) => x.id), ["1", "2"]);
  assert.equal(r[1].texto, "do servidor");
});

test("mesclar: o que só existe na tela vai para o fim", () => {
  const r = mesclar([c("1"), c("2")], [c("3")]);
  assert.deepEqual(r.map((x) => x.id), ["1", "2", "3"]);
});

test("mesclar: servidor vazio mantém o que está na tela", () => {
  assert.deepEqual(mesclar([], [c("9")]).map((x) => x.id), ["9"]);
});
