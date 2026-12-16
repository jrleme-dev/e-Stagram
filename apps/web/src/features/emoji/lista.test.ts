import test from "node:test";
import assert from "node:assert/strict";
import { GRUPOS_EMOJI, inserirNoCursor } from "./lista.ts";

test("insere no cursor e troca a seleção", () => {
  assert.deepEqual(inserirNoCursor("olá mundo", 3, 3, "😀"), { texto: "olá😀 mundo", cursor: 5 });
  assert.deepEqual(inserirNoCursor("olá mundo", 4, 9, "🔥"), { texto: "olá 🔥", cursor: 6 });
});

test("posições fora do texto são limitadas", () => {
  assert.deepEqual(inserirNoCursor("ab", 99, 120, "😀"), { texto: "ab😀", cursor: 4 });
  assert.deepEqual(inserirNoCursor("ab", -5, -1, "😀"), { texto: "😀ab", cursor: 2 });
});

test("grupos sem item repetido nem vazio", () => {
  const todos = GRUPOS_EMOJI.flatMap((g) => [...g.itens]);
  assert.ok(todos.length > 60);
  assert.equal(new Set(todos).size, todos.length);
});
