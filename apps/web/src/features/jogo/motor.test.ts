import test from "node:test";
import assert from "node:assert/strict";
import {
  ALCANCE, CAIXA, CHAMA_MS, COLUNAS, LINHAS, MAX_BOMBAS, PAVIO_MS, PASSO_JOGADOR_MS, PILAR, PONTOS_BALAO, PONTOS_CAIXA, VAZIO, VIDAS_INICIAIS,
  colocarBomba, criarJogo, criarSorteio, esperaBalaoMs, mover, passo, proximaFase, quantosBaloes, type Estado,
} from "./motor.ts";

// Arena vazia (só bordas e pilares) para testes de explosão sem acaso.
function arena(): Estado {
  const e = criarJogo(1, criarSorteio(7));
  for (let y = 1; y < LINHAS - 1; y++) for (let x = 1; x < COLUNAS - 1; x++) if (!(x % 2 === 0 && y % 2 === 0)) e.grade[y][x] = VAZIO;
  // Um balão parado no canto oposto impede que a fase termine sozinha durante o teste.
  e.baloes = [{ x: 11, y: 9, esperaMs: 1e9, dx: 1, dy: 0 }];
  return e;
}

test("a fase tem borda e pilares fixos, canto inicial livre e a quantidade de balões do nível", () => {
  const e = criarJogo(1, criarSorteio(1));
  assert.equal(e.grade.length, LINHAS);
  assert.ok(e.grade.every((l) => l.length === COLUNAS));
  assert.ok(e.grade[0].every((c) => c === PILAR));
  assert.equal(e.grade[2][2], PILAR);
  for (const [x, y] of [[1, 1], [2, 1], [1, 2]]) assert.equal(e.grade[y][x], VAZIO);
  assert.equal(e.baloes.length, quantosBaloes(1));
  assert.deepEqual([e.jogador.x, e.jogador.y, e.vidas, e.pontos], [1, 1, VIDAS_INICIAIS, 0]);
});

test("balões nascem longe do jogador, em casa livre", () => {
  for (let semente = 1; semente <= 30; semente++) {
    const e = criarJogo(3, criarSorteio(semente));
    for (const b of e.baloes) {
      assert.equal(e.grade[b.y][b.x], VAZIO);
      assert.ok(b.x + b.y >= 8);
    }
  }
});

test("mesma semente gera a mesma fase", () => {
  assert.deepEqual(criarJogo(2, criarSorteio(42)).grade, criarJogo(2, criarSorteio(42)).grade);
});

test("jogador anda uma casa por vez, respeita o intervalo e não atravessa pilar, caixa nem borda", () => {
  const e = arena();
  assert.equal(mover(e, 1, 0), true);
  assert.equal(mover(e, 1, 0), false, "ainda no intervalo");
  passo(e, PASSO_JOGADOR_MS);
  assert.equal(mover(e, 1, 0), true, "passado o intervalo, anda de novo");
  assert.deepEqual([e.jogador.x, e.jogador.y], [3, 1]);
});

test("andar: bloqueios", () => {
  const e = arena();
  assert.equal(mover(e, -1, 0), false, "borda");
  e.grade[1][2] = CAIXA;
  assert.equal(mover(e, 1, 0), false, "caixa");
  e.grade[1][2] = VAZIO;
  assert.equal(mover(e, 1, 1), false, "diagonal");
  assert.equal(mover(e, 1, 0), true);
  passo(e, PASSO_JOGADOR_MS);
  assert.equal(mover(e, 0, 1), false, "pilar em (2,2)");
  assert.equal(mover(e, 1, 0), true);
});

test("bomba: limite de duas, uma por casa, e bloqueia quem tenta entrar", () => {
  const e = arena();
  assert.equal(colocarBomba(e), true);
  assert.equal(colocarBomba(e), false, "mesma casa");
  mover(e, 1, 0);
  passo(e, PASSO_JOGADOR_MS);
  assert.equal(colocarBomba(e), true);
  passo(e, PASSO_JOGADOR_MS);
  mover(e, 1, 0);
  assert.equal(e.bombas.length, MAX_BOMBAS);
  assert.equal(colocarBomba(e), false, "limite");
  passo(e, PASSO_JOGADOR_MS);
  assert.equal(mover(e, -1, 0), false, "voltar para a casa da bomba");
});

test("explosão em cruz com alcance fixo, parando no pilar", () => {
  const e = arena();
  e.jogador.x = 5; e.jogador.y = 5; // longe do centro da bomba
  e.bombas.push({ x: 3, y: 1, ms: 1 });
  passo(e, 1);
  const casas = new Set(e.chamas.map((c) => `${c.x},${c.y}`));
  assert.ok(casas.has("3,1") && casas.has("4,1") && casas.has("5,1") && casas.has("2,1") && casas.has("1,1"));
  assert.ok(!casas.has("6,1"), "além do alcance");
  assert.ok(casas.has("3,2") && casas.has("3,3"), "para baixo: (3,2) e (3,3) livres, a 2 casas");
  assert.ok(!casas.has("3,4"), "além do alcance");
});

test("a chama não passa de pilar", () => {
  const e = arena();
  e.jogador.x = 11; e.jogador.y = 9;
  e.bombas.push({ x: 2, y: 1, ms: 1 });
  passo(e, 1);
  const casas = new Set(e.chamas.map((c) => `${c.x},${c.y}`));
  assert.ok(!casas.has("2,2"), "pilar em (2,2) não pega fogo");
  assert.ok(!casas.has("2,3"), "e protege a casa de trás");
  assert.ok(casas.has("1,1") && casas.has("3,1") && casas.has("4,1"));
});

test("a chama destrói só a primeira caixa da linha e dá pontos", () => {
  const e = arena();
  e.jogador.x = 11; e.jogador.y = 9;
  e.grade[1][5] = CAIXA;
  e.grade[1][6] = CAIXA;
  e.bombas.push({ x: 3, y: 1, ms: 1 });
  passo(e, 1);
  assert.equal(e.grade[1][5], VAZIO);
  assert.equal(e.grade[1][6], CAIXA, "a segunda fica protegida");
  assert.equal(e.pontos, PONTOS_CAIXA);
  assert.ok(e.chamas.some((c) => c.x === 5 && c.y === 1), "a caixa queimada também acende");
  assert.ok(ALCANCE >= 2);
});

test("reação em cadeia: bomba atingida explode junto", () => {
  const e = arena();
  e.jogador.x = 11; e.jogador.y = 9;
  e.bombas.push({ x: 1, y: 1, ms: 1 }, { x: 3, y: 1, ms: PAVIO_MS });
  passo(e, 1);
  assert.equal(e.bombas.length, 0);
  assert.ok(e.chamas.some((c) => c.x === 5 && c.y === 1), "a segunda também lançou chamas");
});

test("chamas somem depois de um tempo", () => {
  const e = arena();
  e.jogador.x = 11; e.jogador.y = 9;
  e.bombas.push({ x: 3, y: 1, ms: 1 });
  passo(e, 1);
  assert.ok(e.chamas.length > 0);
  passo(e, CHAMA_MS);
  assert.equal(e.chamas.length, 0);
});

test("balão na chama morre e rende pontos; sem balões a fase é vencida", () => {
  const e = arena();
  e.jogador.x = 11; e.jogador.y = 9;
  e.baloes = [{ x: 4, y: 1, esperaMs: 9999, dx: 1, dy: 0 }];
  e.bombas.push({ x: 3, y: 1, ms: 1 });
  passo(e, 1);
  assert.equal(e.baloes.length, 0);
  assert.equal(e.pontos, PONTOS_BALAO);
  assert.equal(e.fase, "fase_vencida");
});

test("jogador na própria explosão perde uma vida, volta ao canto e fica protegido; fim após a última", () => {
  const e = arena();
  e.baloes = [{ x: 11, y: 9, esperaMs: 9999, dx: 1, dy: 0 }];
  e.jogador.x = 3; e.jogador.y = 1;
  e.bombas.push({ x: 3, y: 1, ms: 1 });
  passo(e, 1);
  assert.equal(e.vidas, VIDAS_INICIAIS - 1);
  assert.deepEqual([e.jogador.x, e.jogador.y], [1, 1]);
  assert.ok(e.jogador.invulneravelMs > 0);
  assert.equal(e.fase, "jogando");

  e.chamas.push({ x: 1, y: 1, ms: CHAMA_MS });
  passo(e, 1);
  assert.equal(e.vidas, VIDAS_INICIAIS - 1, "protegido não perde outra vida");

  e.jogador.invulneravelMs = 0;
  e.vidas = 1;
  passo(e, 1);
  assert.equal(e.vidas, 0);
  assert.equal(e.fase, "fim");
  assert.equal(mover(e, 1, 0), false, "fim de jogo não aceita comandos");
  assert.equal(colocarBomba(e), false);
});

test("balão que encosta no jogador tira uma vida", () => {
  const e = arena();
  e.baloes = [{ x: 2, y: 1, esperaMs: 9999, dx: 1, dy: 0 }];
  e.jogador.x = 2; e.jogador.y = 1;
  passo(e, 1);
  assert.equal(e.vidas, VIDAS_INICIAIS - 1);
});

test("balão anda, não atravessa pilar, caixa nem bomba, e nunca sai da arena", () => {
  const e = criarJogo(4, criarSorteio(99));
  e.bombas.push({ x: 1, y: 3, ms: 999999 });
  for (let i = 0; i < 400; i++) {
    passo(e, 100);
    for (const b of e.baloes) {
      assert.ok(b.x > 0 && b.y > 0 && b.x < COLUNAS - 1 && b.y < LINHAS - 1);
      assert.equal(e.grade[b.y][b.x], VAZIO);
      assert.ok(!(b.x === 1 && b.y === 3));
    }
    if (e.fase !== "jogando") break;
  }
});

test("próxima fase mantém vidas, soma pontos e aumenta a dificuldade", () => {
  const e = arena();
  e.vidas = 2;
  e.pontos = 120;
  e.nivel = 2;
  const n = proximaFase(e);
  assert.equal(n.nivel, 3);
  assert.equal(n.vidas, 2);
  assert.ok(n.pontos > 120);
  assert.equal(n.baloes.length, quantosBaloes(3));
  assert.ok(esperaBalaoMs(3) < esperaBalaoMs(1));
  assert.equal(quantosBaloes(99), 6, "limite de balões");
});
