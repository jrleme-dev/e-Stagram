import { test } from "node:test";
import assert from "node:assert/strict";
import { mencaoEmDigitacao, segmentar } from "./texto.ts";

const v = new Set(["bia.men", "cai"]);

test("segmentar: só vira link quem está na lista de válidos", () => {
  const t = segmentar("oi @Bia.Men e @naoexiste, @cai!", new Set(["bia.men", "cai.men"]));
  assert.deepEqual(t.filter((x) => x.tipo === "mencao").map((x) => x.usuario), ["bia.men"]);
  assert.equal(t.map((x) => x.valor).join(""), "oi @Bia.Men e @naoexiste, @cai!");
});

test("segmentar: e-mail, @ colado em palavra e nome curto não viram link", () => {
  const t = segmentar("a@bia.men @bi @@bia.men", new Set(["bia.men", "bi"]));
  assert.equal(t.filter((x) => x.tipo === "mencao").length, 0);
});

test("segmentar: ponto final não entra no usuário; preserva o texto original", () => {
  const t = segmentar("fala @bia.men.", new Set(["bia.men"]));
  assert.equal(t.find((x) => x.tipo === "mencao")?.valor, "@bia.men");
  assert.equal(t.map((x) => x.valor).join(""), "fala @bia.men.");
});

test("segmentar: HTML fica como texto puro (o React escapa)", () => {
  const t = segmentar("<b>@bia.men</b>", new Set(["bia.men"]));
  assert.equal(t.map((x) => x.valor).join(""), "<b>@bia.men</b>");
  assert.equal(t[0]?.tipo, "texto");
});

test("mencaoEmDigitacao", () => {
  assert.deepEqual(mencaoEmDigitacao("oi @bi", 6), { inicio: 3, consulta: "bi" });
  assert.deepEqual(mencaoEmDigitacao("@", 1), { inicio: 0, consulta: "" });
  assert.equal(mencaoEmDigitacao("oi a@bi", 7), null);
  assert.equal(mencaoEmDigitacao("oi @bia ", 8), null);
  assert.equal(v.size, 2);
});
