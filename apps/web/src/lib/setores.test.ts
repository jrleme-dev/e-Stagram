import { test } from "node:test";
import assert from "node:assert/strict";
import { ehSetor, SETORES } from "./setores.ts";

test("tem os sete setores da empresa", () => {
  assert.deepEqual([...SETORES], ["DS", "TI", "SUP", "COM", "DP", "DH", "VEN"]);
});

test("aceita só valores da lista, com a mesma grafia", () => {
  assert.equal(ehSetor("TI"), true);
  assert.equal(ehSetor("ti"), false);
  assert.equal(ehSetor(""), false);
  assert.equal(ehSetor("Qualidade"), false);
});
