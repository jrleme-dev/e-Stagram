import assert from "node:assert/strict";
import { test } from "node:test";
import { dobrarLinha, escaparTexto, gerarIcs } from "./ics.ts";
import {
  enderecoSeguro, linkMapa,
  agruparPorMes, instanteDe, linkSeguro, opcaoDisponivel, parametrosEvento, parseEvento, parseEventoNoFeed, partesDoInstante, proximoDia, rotuloQuando, situacao, validarForm,
  type CamposForm,
} from "./tipos.ts";

const ID = "5f1c1f3a-1b7e-4b0c-9d1e-0123456789ab";
const AGORA = new Date("2026-12-22T15:00:00Z"); // 12:00 em Brasília

const base: CamposForm = {
  titulo: "Confraternização", descricao: "", diaInteiro: false, dataInicio: "2026-12-24", horaInicio: "14:00", dataFim: "", horaFim: "17:00", local: "Auditório", endereco: "", link: "",
};

test("instanteDe usa o horário de Brasília e recusa datas impossíveis", () => {
  assert.equal(instanteDe("2026-12-24", "14:00"), "2026-12-24T17:00:00.000Z");
  assert.equal(instanteDe("2026-02-31", "10:00"), null);
  assert.equal(instanteDe("2026-12-24", "24:00"), null);
  assert.equal(instanteDe("24/12/2026", "10:00"), null);
  assert.deepEqual(partesDoInstante("2026-12-24T17:00:00.000Z"), { data: "2026-12-24", hora: "14:00" });
  assert.equal(proximoDia("2026-12-31"), "2027-01-01");
});

test("validarForm aceita um evento válido e converte os instantes", () => {
  const r = validarForm(base, AGORA);
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.inicio, "2026-12-24T17:00:00.000Z");
    assert.equal(r.fim, "2026-12-24T20:00:00.000Z");
  }
});

test("validarForm recusa campos inválidos", () => {
  const ruim = (c: Partial<CamposForm>) => validarForm({ ...base, ...c }, AGORA);
  const erros = (c: Partial<CamposForm>) => { const r = ruim(c); return r.ok ? {} : r.erros; };
  assert.ok(erros({ titulo: "ab" }).titulo);
  assert.ok(erros({ titulo: "x".repeat(121) }).titulo);
  assert.ok(erros({ titulo: "linha1\nlinha2" }).titulo);
  assert.ok(erros({ titulo: "ok\u202ecuidado" }).titulo); // controle bidirecional
  assert.ok(erros({ local: "a" }).local);
  // Endereço é opcional: vazio vale; curto, longo, com quebra de linha ou marca de inversão não.
  assert.equal(erros({ endereco: "" }).endereco, undefined);
  assert.equal(erros({ endereco: "  Av. Paulista, 1000, São Paulo  " }).endereco, undefined);
  assert.ok(erros({ endereco: "Rua" }).endereco);
  assert.ok(erros({ endereco: "a".repeat(201) }).endereco);
  assert.ok(erros({ endereco: "Rua A, 1\nRua B, 2" }).endereco);
  assert.ok(erros({ endereco: "Rua A, 1\u202E" }).endereco);
  assert.ok(erros({ descricao: "x".repeat(2001) }).descricao);
  assert.ok(erros({ link: "http://inseguro.example" }).link);
  assert.ok(erros({ link: "https://user@exemplo.com" }).link);
  assert.ok(erros({ link: "javascript:alert(1)" }).link);
  assert.ok(erros({ dataInicio: "" }).inicio);
  assert.ok(erros({ dataInicio: "2026-12-20" }).inicio); // no passado
  assert.ok(erros({ dataInicio: "2029-01-01" }).inicio); // além de 2 anos
  assert.ok(erros({ horaFim: "13:00" }).fim); // término antes do início
  assert.ok(erros({ dataFim: "2027-02-10", horaFim: "10:00" }).fim); // mais de 30 dias
});

test("validarForm de dia inteiro ignora horas e aceita intervalo de dias", () => {
  const r = validarForm({ ...base, diaInteiro: true, horaInicio: "", horaFim: "", dataFim: "2026-12-26" }, AGORA);
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.inicio, "2026-12-24T03:00:00.000Z");
  const invertido = validarForm({ ...base, diaInteiro: true, dataFim: "2026-12-23" }, AGORA);
  assert.equal(invertido.ok, false);
  const hoje = validarForm({ ...base, diaInteiro: true, dataInicio: "2026-12-22" }, AGORA);
  assert.ok(hoje.ok); // dia inteiro de hoje ainda termina no futuro
});

test("linkSeguro só aceita https sem credenciais", () => {
  assert.equal(linkSeguro("https://meet.exemplo.com/sala?x=1#a"), "https://meet.exemplo.com/sala?x=1#a");
  assert.equal(linkSeguro("http://meet.exemplo.com"), null);
  assert.equal(linkSeguro("https://u:p@exemplo.com"), null);
  assert.equal(linkSeguro("https://exemplo.com/a b"), null);
  assert.equal(linkSeguro("//exemplo.com"), null);
  assert.equal(linkSeguro(null), null);
  assert.equal(linkSeguro("https://" + "a".repeat(300) + ".com"), null);
});

test("rotuloQuando cobre horário, intervalo, dia inteiro e sem fim", () => {
  const e = { inicio: "2026-12-24T17:00:00.000Z", fim: "2026-12-24T20:00:00.000Z", diaInteiro: false };
  assert.equal(rotuloQuando(e), "Quinta-feira, 24/12/2026 · 14:00 – 17:00");
  assert.equal(rotuloQuando({ ...e, fim: null }, false), "24/12/2026 · 14:00");
  assert.equal(rotuloQuando({ inicio: "2026-12-24T03:00:00.000Z", fim: null, diaInteiro: true }, false), "24/12/2026 · Dia inteiro");
  assert.equal(rotuloQuando({ inicio: "2026-12-24T03:00:00.000Z", fim: "2026-12-26T03:00:00.000Z", diaInteiro: true }, false), "24/12/2026 a 26/12/2026 · Dia inteiro");
});

test("situacao e opcaoDisponivel dependem do relógio", () => {
  const ev = { inicio: "2026-12-22T14:00:00.000Z", terminaEm: "2026-12-22T16:00:00.000Z", estado: "ativo" as const };
  assert.equal(situacao(ev, AGORA), "andamento");
  assert.equal(situacao({ ...ev, terminaEm: "2026-12-22T14:30:00.000Z" }, AGORA), "encerrado");
  assert.equal(situacao({ ...ev, inicio: "2026-12-23T14:00:00.000Z", terminaEm: "2026-12-23T15:00:00.000Z" }, AGORA), "proximo");
  assert.equal(situacao({ ...ev, estado: "cancelado" }, AGORA), "cancelado");
  assert.equal(opcaoDisponivel("2026-12-22T15:00:01.000Z", AGORA), true);
  assert.equal(opcaoDisponivel("2026-12-22T15:00:00.000Z", AGORA), false);
});

test("agruparPorMes mantém a ordem e separa os meses", () => {
  const g = agruparPorMes([{ inicio: "2026-12-24T17:00:00.000Z" }, { inicio: "2026-12-30T17:00:00.000Z" }, { inicio: "2027-01-05T17:00:00.000Z" }]);
  assert.deepEqual(g.map((x) => [x.mes, x.itens.length]), [["Dezembro de 2026", 2], ["Janeiro de 2027", 1]]);
});

const linhaEvento = {
  id: ID, titulo: "Confra", local: "Sala 1", inicio: "2026-12-24T17:00:00+00:00", fim: null, termina_em: "2026-12-24T17:00:00+00:00", dia_inteiro: false,
  estado: "ativo", instante_vespera: "2026-12-23T20:00:00+00:00", instante_no_dia: "2026-12-24T16:00:00+00:00",
};

test("parsers recusam formas inesperadas e aceitam o JSON do banco", () => {
  const f = parseEventoNoFeed({ ...linhaEvento, trecho: "Resumo", meu_lembrete: null });
  assert.ok(f);
  assert.equal(f?.meuLembrete, null);
  assert.equal(parseEventoNoFeed({ ...linhaEvento, id: "nao-e-uuid" }), null);
  assert.equal(parseEventoNoFeed({ ...linhaEvento, estado: "apagado" }), null);
  assert.equal(parseEventoNoFeed(null), null);
  const ev = parseEvento({ ...linhaEvento, descricao: "x", link: "javascript:alert(1)", total_lembretes: 3, pode_gerir: true, capa: null, criado_por: null, meu_lembrete: { vespera: true, no_dia: false } });
  assert.ok(ev);
  assert.equal(ev?.link, null);
  assert.equal(ev?.totalLembretes, 3);
  assert.deepEqual(ev?.meuLembrete, { vespera: true, noDia: false });
  assert.equal(parseEvento({ ...linhaEvento, total_lembretes: -1 })?.totalLembretes, 0);
});

test("ICS: escapa texto, usa CRLF, UID estável e dia inteiro com fim exclusivo", () => {
  assert.equal(escaparTexto("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne");
  const e = { id: ID, titulo: "Reunião, geral", descricao: "Linha 1\nLinha 2", inicio: "2026-12-24T17:00:00.000Z", fim: "2026-12-24T20:00:00.000Z", diaInteiro: false, local: "Sala; 1", link: "https://meet.exemplo.com/x" };
  const ics = gerarIcs(e, AGORA);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(ics.includes(`UID:evento-${ID}@e-stagram\r\n`));
  assert.ok(ics.includes("DTSTART:20261224T170000Z\r\n"));
  assert.ok(ics.includes("DTEND:20261224T200000Z\r\n"));
  assert.ok(ics.includes("SUMMARY:Reunião\\, geral\r\n"));
  assert.ok(ics.includes("LOCATION:Sala\\; 1\r\n"));
  assert.ok(ics.includes("URL:https://meet.exemplo.com/x\r\n"));
  assert.equal(ics.includes("\n\n"), false);

  const dia = gerarIcs({ ...e, diaInteiro: true, inicio: "2026-12-24T03:00:00.000Z", fim: "2026-12-26T03:00:00.000Z" }, AGORA);
  assert.ok(dia.includes("DTSTART;VALUE=DATE:20261224\r\n"));
  assert.ok(dia.includes("DTEND;VALUE=DATE:20261227\r\n"));
});

test("ICS: injeção por quebra de linha não cria propriedades novas e link inseguro some", () => {
  const ics = gerarIcs({ id: ID, titulo: "Oi\r\nATTENDEE:mailto:x@y.z", descricao: "", inicio: "2026-12-24T17:00:00.000Z", fim: null, diaInteiro: false, local: "L1", link: "javascript:alert(1)" }, AGORA);
  assert.equal(ics.split("\r\n").some((l) => l.startsWith("ATTENDEE")), false);
  assert.equal(ics.includes("URL:"), false);
});

test("ICS: linhas longas são dobradas em 75 bytes sem partir caracteres", () => {
  const longa = dobrarLinha("SUMMARY:" + "ação ".repeat(60));
  for (const parte of longa.split("\r\n")) assert.ok(new TextEncoder().encode(parte).length <= 75);
  assert.equal(longa.split("\r\n").map((p, i) => (i ? p.slice(1) : p)).join(""), "SUMMARY:" + "ação ".repeat(60));
});

test("parametrosEvento sempre envia todas as chaves, com null no que está vazio (o PostgREST não acha a função sem elas)", () => {
  const minimo = parametrosEvento({ titulo: "Reunião", descricao: "", inicio: "2026-12-24T17:00:00.000Z", fim: null, diaInteiro: false, local: "Sala 2", link: null }, null);
  assert.deepEqual(Object.keys(minimo).sort(), ["p_capa", "p_descricao", "p_dia_inteiro", "p_endereco", "p_fim", "p_inicio", "p_link", "p_local", "p_titulo"]);
  assert.equal(minimo.p_fim, null);
  assert.equal(minimo.p_link, null);
  assert.equal(minimo.p_capa, null);
  for (const v of Object.values(minimo)) assert.notEqual(v, undefined);
  const cheio = parametrosEvento({ titulo: "Reunião", descricao: "x", inicio: "2026-12-24T17:00:00.000Z", fim: "2026-12-24T18:00:00.000Z", diaInteiro: true, local: "Sala 2", link: "https://exemplo.com.br" }, { path: "a/b/0.webp", largura: 1, altura: 1, alt: null });
  assert.equal(cheio.p_fim, "2026-12-24T18:00:00.000Z");
  assert.equal(cheio.p_link, "https://exemplo.com.br");
  assert.equal(cheio.p_capa?.path, "a/b/0.webp");
});

test("endereço: parametrosEvento manda texto aparado ('' = sem endereço), nunca null", () => {
  const sem = parametrosEvento({ titulo: "Reunião", descricao: "", inicio: "2026-12-24T17:00:00.000Z", fim: null, diaInteiro: false, local: "Sala 2", link: null }, null);
  assert.equal(sem.p_endereco, "");
  const com = parametrosEvento({ titulo: "Reunião", descricao: "", inicio: "2026-12-24T17:00:00.000Z", fim: null, diaInteiro: false, local: "Sala 2", endereco: "  Rua A, 10  ", link: null }, null);
  assert.equal(com.p_endereco, "Rua A, 10");
});

test("endereço vindo do banco: só texto de uma linha com 5 a 200 caracteres; o resto vira 'sem endereço'", () => {
  assert.equal(enderecoSeguro("Av. Paulista, 1000 - São Paulo"), "Av. Paulista, 1000 - São Paulo");
  for (const ruim of [null, undefined, 5, "", "Rua", "a".repeat(201), "Rua A, 1\nRua B", "Rua A, 1\u202E"]) assert.equal(enderecoSeguro(ruim), null);
});

test("linkMapa: só o endereço, codificado; domínio e esquema fixos (sem injeção de parâmetro ou de URL)", () => {
  const u = new URL(linkMapa("Rua A, 10 & b=1#x?y=z"));
  assert.equal(u.origin, "https://www.google.com");
  assert.equal(u.pathname, "/maps/search/");
  assert.equal(u.searchParams.get("api"), "1");
  assert.equal(u.searchParams.get("query"), "Rua A, 10 & b=1#x?y=z");
  assert.equal([...u.searchParams.keys()].join(","), "api,query");
  assert.equal(u.hash, "");
  const mal = new URL(linkMapa("https://evil.example/x"));
  assert.equal(mal.origin, "https://www.google.com");
});

// ---------- Busca e calendário (ticket 67) ----------
import { diaCurto, diasComEvento, filtrarEventos, gradeDoMes, mesInicial, normalizarBusca, rotuloMes, somarMeses } from "./filtro.ts";

const L = [
  { id: "a", titulo: "Conexão Criar 2027", local: "Auditório principal", inicio: "2027-01-06T12:00:00.000Z" },
  { id: "b", titulo: "Café com a liderança", local: "Espaço Café", inicio: "2027-01-08T11:30:00.000Z" },
  { id: "c", titulo: "Oficina de design", local: "Sala Horizonte", inicio: "2027-02-03T17:00:00.000Z" },
  // 23h30 em Brasília de 10/01 = 02h30 UTC de 11/01: o dia certo é o de Brasília.
  { id: "d", titulo: "Plantão", local: "Sede", inicio: "2027-01-11T02:30:00.000Z" },
];

test("busca ignora acento, maiúscula e espaços; procura em título e local", () => {
  assert.equal(normalizarBusca("  CAFÉ "), "cafe");
  assert.deepEqual(filtrarEventos(L, "cafe", null).map((e) => e.id), ["b"]);
  assert.deepEqual(filtrarEventos(L, "conexao", null).map((e) => e.id), ["a"]);
  assert.deepEqual(filtrarEventos(L, "horizonte", null).map((e) => e.id), ["c"]);
  assert.deepEqual(filtrarEventos(L, "zzz", null), []);
  assert.equal(filtrarEventos(L, "   ", null), L);
});

test("filtro por dia usa o dia de início em Brasília e combina com a busca", () => {
  assert.deepEqual(filtrarEventos(L, "", "2027-01-06").map((e) => e.id), ["a"]);
  assert.deepEqual(filtrarEventos(L, "", "2027-01-10").map((e) => e.id), ["d"]);
  assert.deepEqual(filtrarEventos(L, "", "2027-01-11"), []);
  assert.deepEqual(filtrarEventos(L, "cafe", "2027-01-06"), []);
  assert.deepEqual(filtrarEventos(L, "cafe", "2027-01-08").map((e) => e.id), ["b"]);
});

test("dias com evento, mês inicial e navegação de meses", () => {
  assert.deepEqual([...diasComEvento(L)].sort(), ["2027-01-06", "2027-01-08", "2027-01-10", "2027-02-03"]);
  assert.equal(mesInicial(L, "2027-01-04T13:00:00.000Z"), "2027-01");
  assert.equal(mesInicial(L, "2026-11-10T13:00:00.000Z"), "2027-01");
  assert.equal(mesInicial([], "2026-11-10T13:00:00.000Z"), "2026-11");
  assert.equal(somarMeses("2027-01", -1), "2026-12");
  assert.equal(somarMeses("2026-12", 1), "2027-01");
  assert.equal(somarMeses("xx", 1), "xx");
});

test("grade do mês: espaços antes do dia 1, quantidade de dias e rótulos", () => {
  const jan = gradeDoMes("2027-01"); // 1º de janeiro de 2027 é sexta-feira
  assert.equal(jan.vazios, 5);
  assert.equal(jan.dias.length, 31);
  assert.equal(jan.dias[0].data, "2027-01-01");
  assert.equal(gradeDoMes("2028-02").dias.length, 29);
  assert.deepEqual(gradeDoMes("2027-13"), { vazios: 0, dias: [] });
  assert.equal(rotuloMes("2027-01"), "Janeiro de 2027");
  assert.equal(diaCurto("2027-01-06"), "06/01");
});
