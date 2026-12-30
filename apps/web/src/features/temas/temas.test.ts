import { test } from "node:test";
import assert from "node:assert/strict";
import { MENSAGENS_TEMA, TEMAS_POST, TETO_TEMA_POST, aceitaTema, idTemaOuNulo, temaPorId } from "./catalogo.ts";

const IDS = ["academia", "corrida", "natacao", "churrasco", "carnaval", "futebol", "aniversario", "viagem", "cafe", "musica"];

test("o catálogo tem os 10 temas aprovados, com nome, ícone do selo, motivo e grafismo", () => {
  assert.deepEqual(TEMAS_POST.map((t) => t.id), IDS);
  for (const t of TEMAS_POST) {
    assert.ok(t.nome.length >= 3, t.id);
    assert.ok(t.selo.length > 10, `${t.id}: ícone do selo`);
    assert.ok(t.motivo.length >= 1 && t.grafismo.nos.length >= 1, t.id);
  }
  assert.deepEqual({ ...TETO_TEMA_POST }, { aplicacoes: 3, horas: 24, simultaneas: 2 });
});

test("identificador desconhecido ou malformado vira 'sem tema' (o post aparece normal)", () => {
  assert.equal(temaPorId("corrida")?.nome, "Corrida");
  for (const ruim of ["", "CORRIDA", "corrida ", "natação", "x'; drop table post;--", "__proto__", "constructor", null, undefined, 42, {}]) {
    assert.equal(temaPorId(ruim), undefined, String(ruim));
  }
  assert.equal(idTemaOuNulo("  cafe "), "cafe");
  assert.equal(idTemaOuNulo("hacker"), null);
  assert.equal(idTemaOuNulo(null), null);
});

test("evento e aviso da Agenda não aceitam tema; post comum e enquete aceitam", () => {
  assert.equal(aceitaTema({}), true);
  assert.equal(aceitaTema({ evento: {} }), false);
  assert.equal(aceitaTema({ agenda: {} }), false);
  const comEnquete = { evento: undefined, enquete: {} };
  assert.equal(aceitaTema(comEnquete), true);
});

test("as mensagens de erro do banco têm texto para a pessoa", () => {
  for (const k of ["tema_invalido", "tema_indisponivel", "limite_temas"]) assert.ok(MENSAGENS_TEMA[k]?.length > 10, k);
  assert.match(MENSAGENS_TEMA.limite_temas, /3 temas.*24 horas/);
});
