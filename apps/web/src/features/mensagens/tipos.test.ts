import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { intervaloConversa, marcasDe, mesclar, motivoDoErro, podeEditar, textoMensagem, type MensagemView } from "./tipos.ts";

const msg = (id: number, extra: Partial<MensagemView> = {}): MensagemView => ({
  id, minha: false, texto: `m${id}`, respostaA: null, respostaTexto: null, respostaRemovida: false,
  criadaEm: "2026-12-18T10:00:00Z", editadaEm: null, removidaEm: null, atualizadaEm: "2026-12-18T10:00:00Z", ...extra,
});

describe("textoMensagem", () => {
  it("apara e aceita de 1 a 1000 caracteres", () => {
    assert.equal(textoMensagem("  oi  "), "oi");
    assert.equal(textoMensagem("a".repeat(1000))?.length, 1000);
  });
  it("conta por pontos de código (emoji vale 1)", () => {
    assert.ok(textoMensagem("😀".repeat(1000)));
    assert.equal(textoMensagem("😀".repeat(1001)), null);
  });
  it("recusa vazio, só espaços, longo demais, controle e tipos errados", () => {
    for (const v of ["", "   ", "a".repeat(1001), "a\u0007b", null, 7, undefined]) assert.equal(textoMensagem(v), null);
  });
  it("aceita quebra de linha", () => assert.equal(textoMensagem("a\nb"), "a\nb"));
});

describe("mesclar", () => {
  it("junta por id, substitui as alteradas e ordena", () => {
    const r = mesclar([msg(1), msg(3)], [msg(2), msg(3, { texto: "editada", editadaEm: "2026-12-18T10:05:00Z" })]);
    assert.deepEqual(r.map((m) => m.id), [1, 2, 3]);
    assert.equal(r[2].texto, "editada");
  });
  it("mantém pendentes (id negativo) no fim", () => {
    const r = mesclar([msg(5), msg(-1, { pendente: true })], [msg(6)]);
    assert.deepEqual(r.map((m) => m.id), [5, 6, -1]);
  });
  it("sem novas devolve a mesma lista", () => {
    const a = [msg(1)];
    assert.equal(mesclar(a, []), a);
  });
});

describe("marcasDe", () => {
  it("pega maior id e maior atualizada_em, ignorando pendentes", () => {
    const m = marcasDe([msg(1), msg(4, { atualizadaEm: "2026-12-18T11:00:00Z" }), msg(-1, { pendente: true, atualizadaEm: "2030-01-01T00:00:00Z" })]);
    assert.equal(m.depois, 4);
    assert.equal(m.desde, "2026-12-18T11:00:00Z");
  });
  it("lista vazia não tem marcas", () => assert.deepEqual(marcasDe([]), { depois: null, desde: null }));
});

describe("intervaloConversa", () => {
  it("pausa com a aba escondida", () => assert.equal(intervaloConversa({ visivel: false, msSemNovidade: 0 }), null));
  it("fica mais espaçado quanto mais parada a conversa", () => {
    assert.equal(intervaloConversa({ visivel: true, msSemNovidade: 1_000 }), 3_000);
    assert.equal(intervaloConversa({ visivel: true, msSemNovidade: 120_000 }), 5_000);
    assert.equal(intervaloConversa({ visivel: true, msSemNovidade: 3_600_000 }), 10_000);
  });
});

describe("podeEditar", () => {
  const agora = Date.parse("2026-12-18T10:20:00Z");
  it("só a própria, não apagada, dentro de 30 minutos", () => {
    assert.equal(podeEditar(msg(1, { minha: true }), agora), true);
    assert.equal(podeEditar(msg(1, { minha: true, criadaEm: "2026-12-18T09:40:00Z" }), agora), false);
    assert.equal(podeEditar(msg(1), agora), false);
    assert.equal(podeEditar(msg(1, { minha: true, removidaEm: "2026-12-18T10:10:00Z" }), agora), false);
    assert.equal(podeEditar(msg(-1, { minha: true, pendente: true }), agora), false);
  });
});

describe("motivoDoErro", () => {
  it("traduz códigos do banco e nunca repassa texto interno", () => {
    assert.equal(motivoDoErro("limite_mensagens"), "limite");
    assert.equal(motivoDoErro("conversa_indisponivel"), "indisponivel");
    assert.equal(motivoDoErro("texto_invalido"), "invalido");
    assert.equal(motivoDoErro("mensagem_nao_editavel"), "nao_editavel");
    assert.equal(motivoDoErro("relation public.mensagem does not exist"), "rede");
  });
});
