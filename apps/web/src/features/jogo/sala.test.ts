import test from "node:test";
import assert from "node:assert/strict";
import { criarSorteio } from "./motor.ts";
import {
  EVENTO_COMANDO, EVENTO_ESTADO, LIMITE_COMANDOS_POR_S, apelidoPadrao, criarLimitador, criarSnapshot, eleitoHost, estadoDeSnapshot, idValido, lerComando,
  lerPresencas, lerSnapshot, limparApelido, novoId,
} from "./protocolo.ts";
import { abrirSala, criarRele, type Sala } from "./sala.ts";
import { CANTOS, CONTAGEM_MS, criarSala, entrar, passo } from "./versus.ts";

test("apelido: aceita letras, números e separadores simples; recusa o resto", () => {
  assert.equal(limparApelido("  Ana   Lu "), "Ana Lu");
  assert.equal(limparApelido("João_9"), "João_9");
  for (const ruim of ["a", "x".repeat(13), "<b>oi</b>", "ab\u0000", "😀😀", "..", "   ", 5, null, "a".repeat(100)]) assert.equal(limparApelido(ruim), null, String(ruim));
});

test("ids: formato fixo; novoId gera ids válidos e diferentes", () => {
  const a = novoId(); const b = novoId();
  assert.ok(idValido(a) && idValido(b));
  assert.notEqual(a, b);
  for (const ruim of ["", "ABC12345", "abc", "a".repeat(13), "ab cd123", null, 12345678]) assert.equal(idValido(ruim), false);
  assert.match(apelidoPadrao("abcdef12"), /^Jogador abc$/);
});

test("presenças: descarta lixo, repetidos e ordena do mais antigo (host) ao mais novo", () => {
  const lista = lerPresencas([
    { id: "bbbbbbbb", apelido: "Beto", entrou: 20 },
    { id: "aaaaaaaa", apelido: "Ana", entrou: 10 },
    { id: "aaaaaaaa", apelido: "Clone", entrou: 1 },
    { id: "cccccccc", apelido: "<script>", entrou: 30 },
    { id: "dddddddd", apelido: "Dani", entrou: -1 },
    { id: "eeeeeeee", apelido: "Edu", entrou: "x" },
    null, "x", 3,
  ]);
  assert.deepEqual(lista.map((p) => p.id), ["aaaaaaaa", "bbbbbbbb", "cccccccc"]);
  assert.equal(lista[0].apelido, "Ana", "o primeiro registro do id vale");
  assert.equal(lista[2].apelido, "Jogador ccc", "apelido inválido vira o padrão");
  assert.equal(eleitoHost(lista), "aaaaaaaa");
  assert.equal(eleitoHost([]), null);
  assert.deepEqual(lerPresencas("nao e lista"), []);
  const empate = lerPresencas([{ id: "bbbbbbbb", entrou: 5 }, { id: "aaaaaaaa", entrou: 5 }]);
  assert.equal(empate[0].id, "aaaaaaaa", "empate decide pelo id");
});

test("comando: só formatos exatos", () => {
  assert.deepEqual(lerComando({ id: "aaaaaaaa", dx: 1, dy: 0 }), { id: "aaaaaaaa", dx: 1, dy: 0 });
  assert.deepEqual(lerComando({ id: "aaaaaaaa", bomba: true }), { id: "aaaaaaaa", bomba: true });
  assert.deepEqual(lerComando({ id: "aaaaaaaa", dx: 0, dy: -1, bomba: true }), { id: "aaaaaaaa", dx: 0, dy: -1, bomba: true });
  for (const ruim of [null, 5, {}, { id: "x" }, { id: "aaaaaaaa" }, { id: "aaaaaaaa", dx: 1 }, { id: "aaaaaaaa", dx: 1, dy: 1 }, { id: "aaaaaaaa", dx: 9, dy: 0 },
    { id: "aaaaaaaa", dx: "1", dy: 0 }, { id: "aaaaaaaa", bomba: false }, { id: "aaaaaaaa", bomba: 1 }]) assert.equal(lerComando(ruim), null, JSON.stringify(ruim));
});

test("limitador de comandos: corta o excesso por jogador e libera depois de 1 s", () => {
  const ok = criarLimitador(3);
  assert.deepEqual([0, 10, 20, 30].map((t) => ok("a", t)), [true, true, true, false]);
  assert.equal(ok("b", 40), true, "outro jogador tem a própria cota");
  assert.equal(ok("a", 1100), true);
  assert.ok(LIMITE_COMANDOS_POR_S >= 10, "dá para jogar normalmente");
});

function estadoExemplo() {
  const e = criarSala(criarSorteio(7));
  entrar(e, "aaaaaaaa", "Ana"); entrar(e, "bbbbbbbb", "Beto");
  passo(e, 1); passo(e, CONTAGEM_MS);
  e.bombas.push({ x: 1, y: 1, ms: 1500, dono: "aaaaaaaa" });
  return e;
}

test("snapshot: ida e volta preserva o estado e cabe no limite", () => {
  const e = estadoExemplo();
  const s = criarSnapshot(e, "aaaaaaaa", 5);
  const lido = lerSnapshot(JSON.parse(JSON.stringify(s)));
  assert.ok(lido);
  const volta = estadoDeSnapshot(lido);
  assert.deepEqual(volta.grade, e.grade);
  assert.equal(volta.fase, "jogando");
  assert.deepEqual(volta.jogadores.map((j) => [j.id, j.x, j.y, j.vidas]), e.jogadores.map((j) => [j.id, j.x, j.y, j.vidas]));
  assert.deepEqual(volta.bombas, e.bombas);
  assert.ok(JSON.stringify(s).length < 3000, `tamanho ${JSON.stringify(s).length}`);
});

test("snapshot: rejeita adulterações (tipos, faixas, tamanhos, repetição)", () => {
  const base = JSON.parse(JSON.stringify(criarSnapshot(estadoExemplo(), "aaaaaaaa", 5)));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Livre = { [k: string]: any };
  const muda = (f: (s: Livre) => void) => { const c = JSON.parse(JSON.stringify(base)); f(c); return lerSnapshot(c); };
  assert.ok(lerSnapshot(base));
  assert.equal(muda((s) => { s.h = "ruim!"; }), null);
  assert.equal(muda((s) => { s.n = -1; }), null);
  assert.equal(muda((s) => { s.n = 1.5; }), null);
  assert.equal(muda((s) => { s.f = 9; }), null);
  assert.equal(muda((s) => { s.g = s.g.slice(1); }), null);
  assert.equal(muda((s) => { s.g = "9".repeat(s.g.length); }), null);
  assert.equal(muda((s) => { s.j[0][3] = 99; }), null, "x fora da arena");
  assert.equal(muda((s) => { s.j[0][1] = "<img onerror=1>"; }), null, "apelido inválido");
  assert.equal(muda((s) => { s.j[1][0] = s.j[0][0]; }), null, "id repetido");
  assert.equal(muda((s) => { s.j[1][2] = s.j[0][2]; }), null, "vaga repetida");
  assert.equal(muda((s) => { s.j.push([...s.j[0]], [...s.j[0]], [...s.j[0]]); }), null, "mais de 4");
  assert.equal(muda((s) => { s.b = Array.from({ length: 17 }, () => [1, 1, 100, "aaaaaaaa"]); }), null);
  assert.equal(muda((s) => { s.c = [[1, 1, 100]]; }), null);
  assert.equal(muda((s) => { s.v = "xx"; }), null);
  assert.equal(lerSnapshot(null), null);
  assert.equal(lerSnapshot("x"), null);
  assert.equal(lerSnapshot({ ...base, extra: "a".repeat(7000) }), null, "grande demais");
});

// --- Salas conectadas por um relé em memória ---
type Par = { sala: Sala; cair: () => void };
function jogador(rele: ReturnType<typeof criarRele>, id: string, apelido: string, relogio: { t: number }): Par {
  const t = rele.novoTransporte();
  return { sala: abrirSala({ id, apelido, transporte: t, agora: () => relogio.t, sorteio: criarSorteio(9) }), cair: () => t.cair() };
}
function rodar(pares: Par[], relogio: { t: number }, ms: number) {
  for (let gasto = 0; gasto < ms; gasto += 16) { relogio.t += 16; for (const p of pares) p.sala.tick(16); }
}

test("duas pessoas na mesma sala: o mais antigo é o host e o outro enxerga o mesmo estado", () => {
  const rele = criarRele(); const rel = { t: 1000 };
  const ana = jogador(rele, "aaaaaaaa", "Ana", rel); rel.t += 50;
  const beto = jogador(rele, "bbbbbbbb", "Beto", rel);
  assert.equal(ana.sala.souHost(), true);
  assert.equal(beto.sala.souHost(), false);
  rodar([ana, beto], rel, CONTAGEM_MS + 500);
  assert.equal(ana.sala.estado().fase, "jogando");
  assert.equal(beto.sala.estado().fase, "jogando");
  assert.deepEqual(beto.sala.estado().jogadores.map((j) => j.apelido).sort(), ["Ana", "Beto"]);
  assert.equal(beto.sala.status(), "ok");
});

test("comandos do convidado chegam ao host e o resultado volta no estado", () => {
  const rele = criarRele(); const rel = { t: 1000 };
  const ana = jogador(rele, "aaaaaaaa", "Ana", rel); rel.t += 50;
  const beto = jogador(rele, "bbbbbbbb", "Beto", rel);
  rodar([ana, beto], rel, CONTAGEM_MS + 200);
  const antes = beto.sala.estado().jogadores.find((j) => j.id === "bbbbbbbb")!;
  const x0 = antes.x;
  beto.sala.comando(-1, 0);
  rodar([ana, beto], rel, 400);
  const depois = beto.sala.estado().jogadores.find((j) => j.id === "bbbbbbbb")!;
  assert.ok(depois.x < x0, `x ${x0} -> ${depois.x}`);
  beto.sala.comando(0, 0, true);
  rodar([ana, beto], rel, 200);
  assert.ok(beto.sala.estado().bombas.some((b) => b.dono === "bbbbbbbb"));
});

test("o host sai: o próximo mais antigo assume e continua do último estado", () => {
  const rele = criarRele(); const rel = { t: 1000 };
  const ana = jogador(rele, "aaaaaaaa", "Ana", rel); rel.t += 50;
  const beto = jogador(rele, "bbbbbbbb", "Beto", rel); rel.t += 50;
  const cris = jogador(rele, "cccccccc", "Cris", rel);
  rodar([ana, beto, cris], rel, CONTAGEM_MS + 600);
  const rodada = cris.sala.estado().rodada;
  ana.cair();
  assert.equal(beto.sala.souHost(), true);
  assert.equal(cris.sala.souHost(), false);
  assert.equal(beto.sala.estado().fase, "jogando", "não reinicia a partida");
  assert.equal(beto.sala.estado().rodada, rodada);
  rodar([beto, cris], rel, 600);
  assert.deepEqual(cris.sala.estado().jogadores.map((j) => j.id).sort(), ["bbbbbbbb", "cccccccc"]);
});

test("quem não é host ignora comandos; o host ignora comando de quem não está na sala e estado de falso host", () => {
  const rele = criarRele(); const rel = { t: 1000 };
  const ana = jogador(rele, "aaaaaaaa", "Ana", rel); rel.t += 50;
  const beto = jogador(rele, "bbbbbbbb", "Beto", rel);
  const intruso = rele.novoTransporte();
  rodar([ana, beto], rel, CONTAGEM_MS + 200);
  const antes = JSON.stringify(beto.sala.estado().jogadores.map((j) => [j.id, j.x, j.y]));
  intruso.enviar(EVENTO_COMANDO, { id: "zzzzzzzz", dx: 1, dy: 0 });                            // não está na sala
  intruso.enviar(EVENTO_ESTADO, criarSnapshot(criarSala(criarSorteio(1)), "zzzzzzzz", 99999)); // não é o host eleito
  intruso.enviar(EVENTO_ESTADO, { lixo: true });
  intruso.enviar("outro", { x: 1 });
  assert.equal(JSON.stringify(beto.sala.estado().jogadores.map((j) => [j.id, j.x, j.y])), antes);
  assert.equal(ana.sala.estado().jogadores.length, 2);
});

test("sozinho: treino local, sem enviar nada; a vaga de canto é a primeira", () => {
  const rele = criarRele(); const rel = { t: 0 };
  const ana = jogador(rele, "aaaaaaaa", "Ana", rel);
  rodar([ana], rel, 500);
  assert.equal(ana.sala.estado().fase, "espera");
  const eu = ana.sala.estado().jogadores[0];
  assert.deepEqual([eu.x, eu.y], [...CANTOS[0]]);
});
