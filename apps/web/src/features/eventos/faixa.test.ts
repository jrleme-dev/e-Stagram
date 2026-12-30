import assert from "node:assert/strict";
import { test } from "node:test";
import { diasAte, horarioCurto, podeLembrar, proximidade, selecionarFaixa } from "./faixa.ts";
import type { ResumoEvento } from "./tipos.ts";

const AGORA = new Date("2026-12-30T10:00:00-03:00");
const iso = (t: string) => new Date(`${t}:00-03:00`).toISOString();
function ev(id: string, inicio: string, termina: string, extra: Partial<ResumoEvento> = {}): ResumoEvento {
  return {
    id, titulo: `Evento ${id}`, inicio: iso(inicio), fim: iso(termina), terminaEm: iso(termina), diaInteiro: false, local: "Sede", estado: "ativo", trecho: "segredo",
    capaPath: "a/b/0.webp", postId: "p", meuLembrete: { vespera: false, noDia: false }, instanteVespera: iso(inicio), instanteNoDia: iso(inicio), ...extra,
  };
}
const ids = (l: ResumoEvento[], agora = AGORA) => selecionarFaixa(l, agora).map((e) => e.id);

test("faixa: tira cancelado e terminado (término igual a agora já terminou) e mantém em andamento", () => {
  assert.deepEqual(ids([
    ev("cancelado", "2026-12-31T10:00", "2026-12-31T11:00", { estado: "cancelado" }),
    ev("terminou", "2026-12-30T08:00", "2026-12-30T10:00"),
    ev("andamento", "2026-12-30T09:00", "2026-12-30T10:01"),
  ]), ["andamento"]);
  assert.deepEqual(ids([]), []);
});

test("faixa: o limite é o dia D+14 inteiro em Brasília, não 14 x 24 horas", () => {
  const l = [ev("d14", "2027-01-13T23:59", "2027-01-14T01:00"), ev("d15", "2027-01-14T00:00", "2027-01-14T01:00")];
  assert.deepEqual(ids(l), ["d14"]);
  // 23h30 em Brasília já é o dia seguinte em UTC: "hoje" continua sendo o de Brasília.
  assert.deepEqual(ids(l, new Date("2026-12-30T23:30:00-03:00")), ["d14"]);
  assert.deepEqual(ids(l, new Date("2026-12-31T00:00:00-03:00")), ["d14", "d15"]);
});

test("faixa: quem começou antes de hoje vai para o fim; quem começou hoje continua na frente; empate por id", () => {
  assert.deepEqual(ids([
    ev("campanha", "2026-12-21T00:00", "2027-01-01T00:00"),
    ev("b", "2026-12-31T08:00", "2026-12-31T09:00"),
    ev("a", "2026-12-31T08:00", "2026-12-31T09:00"),
    ev("hoje", "2026-12-30T09:00", "2026-12-30T11:00"),
  ]), ["hoje", "a", "b", "campanha"]);
});

test("faixa: no máximo 5, com o corte depois da ordenação (a campanha antiga cede o lugar)", () => {
  const l = [ev("campanha", "2026-12-21T00:00", "2027-01-02T00:00"), ...[1, 2, 3, 4, 5].map((n) => ev(`e${n}`, `2027-01-0${n}T10:00`, `2027-01-0${n}T11:00`))];
  assert.deepEqual(ids(l), ["e1", "e2", "e3", "e4", "e5"]);
  assert.deepEqual(ids(l.slice(0, 5)), ["e1", "e2", "e3", "e4", "campanha"]);
});

test("faixa: leva ao navegador só os campos do cartão", () => {
  const [e] = selecionarFaixa([ev("x", "2026-12-31T08:00", "2026-12-31T09:00")], AGORA);
  assert.deepEqual(Object.keys(e).sort(), ["diaInteiro", "fim", "id", "inicio", "instanteNoDia", "instanteVespera", "local", "meuLembrete", "terminaEm", "titulo"]);
});

test("selo de proximidade", () => {
  const r = (t: string, agora = AGORA) => proximidade(iso(t), agora).rotulo;
  assert.equal(r("2026-12-21T00:00"), "Acontecendo agora");
  assert.equal(r("2026-12-30T10:00"), "Acontecendo agora");
  assert.equal(r("2026-12-30T10:01"), "Hoje");
  assert.equal(r("2026-12-31T00:00"), "Amanhã");
  assert.equal(r("2027-01-05T14:00"), "Em 6 dias");
  assert.equal(r("2026-12-31T00:10", new Date("2026-12-30T23:50:00-03:00")), "Amanhã");
  assert.equal(diasAte(iso("2026-12-29T23:59"), AGORA), -1);
});

test("horário curto: mesmo dia, sem fim, outro dia e dia inteiro", () => {
  const h = (inicio: string, fim: string | null, diaInteiro = false) => horarioCurto({ inicio: iso(inicio), fim: fim && iso(fim), diaInteiro });
  assert.equal(h("2026-12-30T09:00", "2026-12-30T11:00"), "09:00 – 11:00");
  assert.equal(h("2026-12-30T09:00", null), "09:00");
  assert.equal(h("2026-12-30T14:00", "2027-01-02T17:00"), "14:00 · até 02/01 às 17:00");
  assert.equal(h("2026-12-30T00:00", null, true), "Dia inteiro");
  assert.equal(h("2026-12-30T00:00", "2026-12-30T00:00", true), "Dia inteiro");
  assert.equal(h("2026-12-30T00:00", "2027-01-02T00:00", true), "Dia inteiro · até 02/01");
});

test("lembrar-me: some só com os dois horários vencidos e sem lembrete salvo", () => {
  const nada = { vespera: false, noDia: false };
  const antes = iso("2026-12-30T10:00"), depois = iso("2026-12-30T10:01");
  assert.equal(podeLembrar(nada, antes, antes, AGORA), false);
  assert.equal(podeLembrar(nada, antes, depois, AGORA), true);
  assert.equal(podeLembrar({ vespera: true, noDia: false }, antes, antes, AGORA), true);
});
