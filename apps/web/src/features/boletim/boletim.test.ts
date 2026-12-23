import { test } from "node:test";
import assert from "node:assert/strict";
import { ehUuid, lerBoletim, primeiroNome } from "./boletim.ts";

const ID = "3f2b8a64-5b0e-4f8e-9a53-0d6a7d2f9c11";
const ok = { id: ID, versao: "2026.12.23", titulo: "Novidades", resumo: null, nome: "Maria Souza", itens: [{ titulo: "Tema", texto: "Efeitos de Natal" }] };

test("lerBoletim aceita o formato do banco e devolve só os campos esperados", () => {
  const b = lerBoletim({ ...ok, extra: "ignorado" });
  assert.deepEqual(b, { ...ok, resumo: null });
  assert.ok(!("extra" in (b as object)));
});

test("lerBoletim rejeita formatos inválidos (id, textos longos, itens vazios ou de outro tipo)", () => {
  for (const ruim of [null, undefined, "x", 1, [], { ...ok, id: "1; drop" }, { ...ok, titulo: "" }, { ...ok, titulo: "a".repeat(81) },
    { ...ok, itens: [] }, { ...ok, itens: "x" }, { ...ok, itens: [{ titulo: "a" }] }, { ...ok, itens: [{ titulo: "a", texto: "b".repeat(241) }] },
    { ...ok, itens: Array.from({ length: 21 }, () => ({ titulo: "a", texto: "b" })) }, { ...ok, resumo: 5 }, { ...ok, nome: "" }]) {
    assert.equal(lerBoletim(ruim), null, JSON.stringify(ruim)?.slice(0, 60));
  }
});

test("ehUuid e primeiroNome", () => {
  assert.ok(ehUuid(ID));
  assert.ok(!ehUuid("abc") && !ehUuid(undefined) && !ehUuid(`${ID} `));
  assert.equal(primeiroNome("  Maria  Souza "), "Maria");
  assert.equal(primeiroNome("Junior"), "Junior");
});
