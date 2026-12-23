import test from "node:test";
import assert from "node:assert/strict";
import { dadosDeEstado, estadoDeEdicao, estadoVazio, pendencias, quizVazio, itemVazio, blocoVazio } from "./rascunho.ts";
import { parseAvisoAgenda } from "./aviso.ts";
import { edicaoPadrao, hojeEmBrasilia, linkValido, parseEdicao, somarDias, textoLimpo, type ResumoEdicao } from "./tipos.ts";

const ID = "0b7d8f64-3c2a-4a0e-9d55-1f2d3c4b5a69";

test("link: só https do Núcleo, sem credencial, porta nem host parecido", () => {
  assert.equal(linkValido("https://nucleo.grupocriar.com.br/noticia/1?a=b"), "https://nucleo.grupocriar.com.br/noticia/1?a=b");
  for (const ruim of [
    "http://nucleo.grupocriar.com.br/x", "https://evil.com/", "https://nucleo.grupocriar.com.br.evil.com/x",
    "https://user@nucleo.grupocriar.com.br/x", "https://nucleo.grupocriar.com.br:8443/x", "javascript:alert(1)",
    "https://nucleo.grupocriar.com.br/<script>", "", null, 5,
  ]) assert.equal(linkValido(ruim), null, String(ruim));
});

test("texto: recusa caracteres de controle e marcas bidirecionais", () => {
  assert.equal(textoLimpo("ok", 10), "ok");
  assert.equal(textoLimpo("a\u202Eb", 10), null);
  assert.equal(textoLimpo("a\u0000b", 10), null);
  assert.equal(textoLimpo("a\nb", 10, { linha: true }), null);
  assert.equal(textoLimpo("a".repeat(11), 10), null);
});

test("parseEdicao descarta link de fora e nunca expõe gabarito sem resposta", () => {
  const e = parseEdicao({
    id: ID, tipo: "diaria", data: "2026-12-22", titulo: "Agenda Diária", estado: "publicada",
    itens: [{ secao: "clipping", titulo: "Notícia", link: "https://evil.com/x" }],
    quiz: { pergunta: "Qual?", alternativas: ["a", "b"], resposta: null },
  });
  assert.ok(e);
  assert.equal(e.itens[0].link, null);
  assert.equal(e.quiz?.correta, null);
  assert.equal(e.quiz?.resposta, null);
  assert.equal(parseEdicao({ id: "x", tipo: "diaria", data: "2026-12-22", titulo: "t" }), null);
  assert.equal(parseEdicao({ id: ID, tipo: "outro", data: "2026-12-22", titulo: "t" }), null);
});

test("datas em Brasília e soma de dias", () => {
  assert.equal(hojeEmBrasilia(new Date("2026-12-22T01:30:00Z")), "2026-12-21");
  assert.equal(hojeEmBrasilia(new Date("2026-12-22T12:00:00Z")), "2026-12-22");
  assert.equal(somarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(somarDias("2026-03-01", -1), "2026-02-28");
});

test("edição padrão: a Diária mais nova da data mais recente", () => {
  const r = (id: string, tipo: "diaria" | "especial", data: string): ResumoEdicao => ({ id, tipo, data, titulo: id, subtitulo: null, temQuiz: false, respondida: false });
  assert.equal(edicaoPadrao([]), null);
  assert.equal(edicaoPadrao([r("e1", "especial", "2026-12-22"), r("d1", "diaria", "2026-12-22"), r("d0", "diaria", "2026-12-21")])?.id, "d1");
  assert.equal(edicaoPadrao([r("e1", "especial", "2026-12-22"), r("d0", "diaria", "2026-12-21")])?.id, "e1");
});

test("editor: alternativa em branco não desloca o gabarito", () => {
  const s = estadoVazio("2026-12-22", "Agenda Diária");
  s.quiz = { ...quizVazio(), pergunta: "Qual?", alternativas: ["", "B", "C"], correta: 2 };
  const d = dadosDeEstado(s, "diaria");
  assert.deepEqual(d.quiz?.alternativas, ["B", "C"]);
  assert.equal(d.quiz?.correta, 1);
  s.quiz.correta = 0; // a correta era a em branco: o banco precisa recusar (-1)
  assert.equal(dadosDeEstado(s, "diaria").quiz?.correta, -1);
});

test("editor: Especial não envia itens nem quiz; pendências bloqueiam vazio e link ruim avisa", () => {
  const s = estadoVazio("2026-12-22", "PL 8085/2026");
  s.itens = [{ ...itemVazio("clipping"), titulo: "x" }];
  const d = dadosDeEstado(s, "especial");
  assert.deepEqual(d.itens, []);
  assert.equal(d.quiz, null);
  assert.ok(pendencias(s, "especial").some((p) => p.bloqueia));
  s.corpo = [{ ...blocoVazio("paragrafo"), texto: "Texto" }];
  assert.ok(!pendencias(s, "especial").some((p) => p.bloqueia));

  const dia = estadoVazio("2026-12-22", "Agenda Diária");
  dia.itens = [{ ...itemVazio("clipping"), titulo: "Notícia", link: "https://evil.com/x" }];
  const pend = pendencias(dia, "diaria");
  assert.ok(pend.some((p) => p.campo === "links"));
  assert.ok(!pend.some((p) => p.bloqueia));
});

test("ida e volta: estadoDeEdicao reproduz a edição", () => {
  const e = parseEdicao({
    id: ID, tipo: "diaria", data: "2026-12-22", titulo: "Agenda Diária", estado: "rascunho",
    blocos: [{ secao: "hoje", tipo: "paragrafo", conteudo: { texto: "Bom dia" } }],
    itens: [{ secao: "saude", titulo: "Dica", destaque: true }],
    quiz: { pergunta: "Qual?", alternativas: ["a", "b"], correta: 1, explicacao: "porque" },
  });
  assert.ok(e);
  const d = dadosDeEstado(estadoDeEdicao(e), "diaria");
  assert.equal(d.itens[0].destaque, true);
  assert.equal(d.quiz?.correta, 1);
  assert.equal(d.blocos[0].tipo, "paragrafo");
});

test("aviso da Agenda no feed: só forma conhecida, texto simples e id válido", () => {
  const ok = { id: ID, tipo: "diaria", data: "2026-12-23", titulo: "Agenda Diária" };
  assert.deepEqual(parseAvisoAgenda(ok), ok);
  assert.deepEqual(parseAvisoAgenda({ ...ok, tipo: "especial", titulo: "PL 8085/2026", extra: "<script>" }), { id: ID, tipo: "especial", data: "2026-12-23", titulo: "PL 8085/2026" });
  for (const ruim of [
    null, undefined, "x", [], {}, { ...ok, id: "nao-uuid" }, { ...ok, tipo: "outra" }, { ...ok, data: "23/12/2026" }, { ...ok, data: "2026-13-45" },
    { ...ok, titulo: "" }, { ...ok, titulo: "a\nb" }, { ...ok, titulo: "a\u202Eb" }, { ...ok, titulo: "x".repeat(161) },
  ]) assert.equal(parseAvisoAgenda(ruim), null, JSON.stringify(ruim));
});
