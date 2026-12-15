import assert from "node:assert/strict";
import { test } from "node:test";
import { codificarNome, codificarTempo, decodificarNome, decodificarTempo, ehUuid } from "./cursor.ts";

const ID = "3f2b8c1e-5a4d-4b7e-9c10-0a1b2c3d4e5f";

test("cursor de tempo mantém os microssegundos", () => {
  const c = { criadoEm: "2026-12-15T21:02:38.602123+00:00", id: ID };
  assert.deepEqual(decodificarTempo(codificarTempo(c)), c);
});

test("cursor de nome faz ida e volta, com acentos", () => {
  const c = { nome: "joão d'ávila", id: ID };
  assert.deepEqual(decodificarNome(codificarNome(c)), c);
});

test("cursores inválidos são recusados", () => {
  for (const ruim of [undefined, null, 1, "", "!!", "a".repeat(400), Buffer.from("{}").toString("base64url"), Buffer.from('{"e":"x","i":"y"}').toString("base64url")]) {
    assert.equal(decodificarTempo(ruim), null);
    assert.equal(decodificarNome(ruim), null);
  }
  // timestamp com SQL embutido não passa pela validação de formato
  const injecao = Buffer.from(JSON.stringify({ e: "2026-12-15T00:00:00Z'; drop table post;--", i: ID })).toString("base64url");
  assert.equal(decodificarTempo(injecao), null);
});

test("uuid só aceita o formato canônico", () => {
  assert.equal(ehUuid(ID), true);
  assert.equal(ehUuid(ID + "x"), false);
  assert.equal(ehUuid(null), false);
});
