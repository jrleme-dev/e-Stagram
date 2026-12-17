import { test } from "node:test";
import assert from "node:assert/strict";
import { lerEnquete, percentuais, restante, validarOpcoes } from "./tipos.ts";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const base = () => ({
  encerra_em: "2026-12-18T10:00:00Z", encerrada: false, total: 3, meu_voto: null,
  opcoes: [{ id: U1, posicao: 1, texto: "Sim", votos: null }, { id: U2, posicao: 2, texto: "Não", votos: null }],
});

test("opções: limpa espaços, ignora vazias e confere regras", () => {
  assert.deepEqual(validarOpcoes([" Sim ", "", "Não  talvez"]), { ok: true, opcoes: ["Sim", "Não talvez"] });
  assert.equal(validarOpcoes(["só uma"]).ok, false);
  assert.equal(validarOpcoes(["a", "b", "c", "d", "e"]).ok, false);
  assert.equal(validarOpcoes(["Sim", "sim"]).ok, false);
  assert.equal(validarOpcoes(["Sim", "x".repeat(41)]).ok, false);
  assert.equal(validarOpcoes(["Sim", "x".repeat(40)]).ok, true);
  assert.equal(validarOpcoes(["Sim", "a\u0001b"]).ok, false);
  // emoji conta como 1 caractere
  assert.equal(validarOpcoes(["Sim", "😀".repeat(40)]).ok, true);
});

test("lerEnquete aceita o formato do banco e recusa o resto", () => {
  const v = lerEnquete(base());
  assert.ok(v && v.opcoes.length === 2 && v.meuVoto === null && v.opcoes[0].votos === null);
  assert.equal(lerEnquete(null), null);
  assert.equal(lerEnquete({ ...base(), total: -1 }), null);
  assert.equal(lerEnquete({ ...base(), meu_voto: "x" }), null);
  assert.equal(lerEnquete({ ...base(), opcoes: [base().opcoes[0]] }), null);
  assert.equal(lerEnquete({ ...base(), opcoes: [{ ...base().opcoes[0], id: "nao-uuid" }, base().opcoes[1]] }), null);
  assert.equal(lerEnquete({ ...base(), opcoes: [{ ...base().opcoes[0], votos: 1.5 }, base().opcoes[1]] }), null);
  assert.equal(lerEnquete({ ...base(), encerra_em: "ontem" }), null);
});

test("percentuais somam 100", () => {
  assert.deepEqual(percentuais([0, 0]), [0, 0]);
  assert.deepEqual(percentuais([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(percentuais([2, 1]), [67, 33]);
  assert.equal(percentuais([5, 3, 7, 1]).reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(percentuais([4, 0]), [100, 0]);
});

test("tempo restante", () => {
  const t = Date.parse("2026-12-17T10:00:00Z");
  assert.equal(restante("2026-12-17T09:59:00Z", t), "Encerrada");
  assert.equal(restante("2026-12-17T10:12:00Z", t), "Encerra em 12 min");
  assert.equal(restante("2026-12-17T13:00:00Z", t), "Encerra em 3 h");
  assert.equal(restante("2026-12-21T10:00:00Z", t), "Encerra em 4 dias");
});
