import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  diasDoMes, gradeDoMes, lerAniversariante, lerCartaoAniversario, lerData, lerMesAno, mesVizinho, mesCurto, primeiroNome, rotuloData, rotuloHoje, SEMANA, textoMesAno, tituloCartao, tituloMes,
} from "./tipos.ts";

const ID = "3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b";

describe("lerData", () => {
  it("aceita datas que existem (inclusive 29/02)", () => {
    assert.deepEqual(lerData(2, 29), { mes: 2, dia: 29 });
    assert.deepEqual(lerData("12", "31"), { mes: 12, dia: 31 });
    assert.deepEqual(lerData(1, 1), { mes: 1, dia: 1 });
  });
  it("recusa datas impossíveis e lixo", () => {
    for (const [m, d] of [[2, 30], [4, 31], [13, 1], [0, 5], [1, 0], [1.5, 2], ["abc", 1], [null, 1], [undefined, undefined], ["1e1", "1"], ["-1", "1"]] as const) {
      assert.equal(lerData(m, d), null);
    }
  });
  it("diasDoMes", () => {
    assert.deepEqual([diasDoMes(2), diasDoMes(4), diasDoMes(12)], [29, 30, 31]);
  });
});

describe("rotuloData", () => {
  it("formata em português", () => {
    assert.equal(rotuloData({ mes: 3, dia: 15 }), "15 de março");
    assert.equal(rotuloData({ mes: 3, dia: 1 }), "1º de março");
  });
});

describe("mês e ano na URL", () => {
  it("lê só o formato AAAA-MM dentro do intervalo", () => {
    assert.deepEqual(lerMesAno("2026-12"), { ano: 2026, mes: 12 });
    for (const v of ["2026-13", "2026-00", "1999-01", "2101-01", "2026-1", "x", "2026-12-01", undefined, 5, "../etc"]) assert.equal(lerMesAno(v), null);
  });
  it("vira o ano e respeita os limites", () => {
    assert.deepEqual(mesVizinho({ ano: 2026, mes: 12 }, 1), { ano: 2027, mes: 1 });
    assert.deepEqual(mesVizinho({ ano: 2027, mes: 1 }, -1), { ano: 2026, mes: 12 });
    assert.equal(mesVizinho({ ano: 2020, mes: 1 }, -1), null);
    assert.equal(mesVizinho({ ano: 2100, mes: 12 }, 1), null);
    assert.equal(textoMesAno(2026, 3), "2026-03");
  });
});

describe("lerAniversariante", () => {
  const ok = { perfil_id: ID, usuario: "maria", nome: "Maria", dia: 5, eu: false, hoje: true, post_id: ID };
  it("aceita a linha do banco", () => {
    assert.deepEqual(lerAniversariante(ok), { perfilId: ID, usuario: "maria", nome: "Maria", dia: 5, eu: false, hoje: true, postId: ID });
    assert.equal(lerAniversariante({ ...ok, post_id: null })?.postId, null);
  });
  it("recusa forma inesperada", () => {
    for (const ruim of [null, "x", { ...ok, perfil_id: "1" }, { ...ok, dia: 32 }, { ...ok, dia: "5" }, { ...ok, eu: "sim" }, { ...ok, post_id: "x" }, { ...ok, nome: "" }]) {
      assert.equal(lerAniversariante(ruim), null);
    }
  });
});

describe("lerCartaoAniversario", () => {
  const p = { id: ID, usuario: "maria", nome: "Maria Souza", eu: false };
  it("aceita o formato do feed", () => {
    assert.deepEqual(lerCartaoAniversario({ dia: "2026-12-28", visto: false, pessoas: [p] }), { dia: "2026-12-28", visto: false, pessoas: [p] });
  });
  it("recusa formato inesperado (vira post normal)", () => {
    for (const ruim of [null, {}, { dia: "28/12", visto: false, pessoas: [p] }, { dia: "2026-12-28", visto: "nao", pessoas: [p] }, { dia: "2026-12-28", visto: false, pessoas: [] },
      { dia: "2026-12-28", visto: false, pessoas: [{ ...p, id: "x" }] }, { dia: "2026-12-28", visto: false, pessoas: [{ ...p, eu: 1 }] }]) {
      assert.equal(lerCartaoAniversario(ruim), null);
    }
  });
  it("texto fixo do cartão", () => {
    assert.equal(tituloCartao([{ ...p }]), "Hoje é aniversário de Maria Souza");
    assert.equal(tituloCartao([p, { ...p, id: "x" }]), "Aniversariantes de hoje");
    assert.equal(primeiroNome("Maria Souza"), "Maria");
  });
});

describe("calendário do mês", () => {
  it("dezembro de 2026 começa numa terça e tem 31 dias", () => {
    const g = gradeDoMes(2026, 12);
    assert.equal(g.vazios, 2);
    assert.equal(g.dias, 31);
  });
  it("fevereiro bissexto e comum", () => {
    assert.equal(gradeDoMes(2028, 2).dias, 29);
    assert.equal(gradeDoMes(2027, 2).dias, 28);
    assert.equal(gradeDoMes(2026, 2).vazios, 0);
  });
  it("rótulos: título, hoje e abreviação", () => {
    assert.equal(tituloMes(2026, 12), "Dezembro de 2026");
    assert.equal(rotuloHoje(12, 28), "28 de dezembro");
    assert.equal(mesCurto(12), "dez");
    assert.equal(mesCurto(3), "mar");
    assert.deepEqual(SEMANA, ["D", "S", "T", "Q", "Q", "S", "S"]);
  });
});
