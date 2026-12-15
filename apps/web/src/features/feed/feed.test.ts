import { test } from "node:test";
import assert from "node:assert/strict";
import { codificarCursor, decodificarCursor } from "./cursor.ts";
import { quandoRelativo } from "./tempo.ts";

const ID = "3f2b8a52-6c1e-4f0e-9a4e-2f4d1b7c9e10";

test("cursor: ida e volta preserva microssegundos", () => {
  const c = { criadoEm: "2026-12-15T20:25:35.136123+00:00", id: ID };
  assert.deepEqual(decodificarCursor(codificarCursor(c)), c);
});

test("cursor: rejeita lixo, tipos errados e injeção", () => {
  for (const ruim of [null, undefined, 1, "", "!!!", "a".repeat(300), "e30", "bnVsbA", "W10"]) {
    assert.equal(decodificarCursor(ruim), null);
  }
  const mau = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  assert.equal(decodificarCursor(mau({ e: "2026-12-15", i: ID })), null);
  assert.equal(decodificarCursor(mau({ e: "2026-12-15T20:25:35Z", i: "x' or 1=1 --" })), null);
  assert.equal(decodificarCursor(mau({ e: "2026-12-15T20:25:35Z'; drop table post;--", i: ID })), null);
  assert.equal(decodificarCursor(mau({ e: 5, i: ID })), null);
});

test("tempo relativo", () => {
  const agora = new Date("2026-12-15T15:00:00Z");
  assert.equal(quandoRelativo("2026-12-15T14:59:40Z", agora), "agora");
  assert.equal(quandoRelativo("2026-12-15T14:30:00Z", agora), "há 30 min");
  assert.equal(quandoRelativo("2026-12-15T12:00:00Z", agora), "há 3 h");
  assert.equal(quandoRelativo("2026-12-14T12:00:00Z", agora), "há 1 dia");
  assert.equal(quandoRelativo("2026-12-10T12:00:00Z", agora), "há 5 dias");
  assert.equal(quandoRelativo("lixo", agora), "");
});
