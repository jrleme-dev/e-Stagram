import test from "node:test";
import assert from "node:assert/strict";
import { CAIXA, CHAMA_MS, COLUNAS, INVULNERAVEL_MS, LINHAS, PAVIO_MS, PILAR, VAZIO, criarSorteio } from "./motor.ts";
import {
  CANTOS, CONTAGEM_MS, FIM_RODADA_MS, MAX_BOMBAS_POR_JOGADOR, MAX_JOGADORES, PASSO_VERSUS_MS, PONTOS_ACERTO, PONTOS_CAIXA_V, PONTOS_VITORIA, VIDAS_RODADA,
  achar, criarSala, definirDirecao, entrar, gerarArena, passo, sair, soltarBomba, type Estado,
} from "./versus.ts";

// Sala com dois jogadores já em "jogando", numa arena vazia (só bordas e pilares), sem acaso.
function partida(): Estado {
  const e = criarSala(criarSorteio(5));
  entrar(e, "ana", "Ana");
  entrar(e, "beto", "Beto");
  passo(e, 1); // inicia a rodada (contagem)
  for (let y = 1; y < LINHAS - 1; y++) for (let x = 1; x < COLUNAS - 1; x++) if (!(x % 2 === 0 && y % 2 === 0)) e.grade[y][x] = VAZIO;
  passo(e, CONTAGEM_MS);
  assert.equal(e.fase, "jogando");
  return e;
}

test("a arena tem borda, pilares fixos e os quatro cantos (com vizinhas) livres", () => {
  const g = gerarArena(criarSorteio(3));
  assert.ok(g[0].every((c) => c === PILAR) && g[LINHAS - 1].every((c) => c === PILAR));
  assert.equal(g[2][2], PILAR);
  for (const [cx, cy] of CANTOS) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = cx + dx; const y = cy + dy;
      if (Math.abs(dx) + Math.abs(dy) <= 2 && g[y]?.[x] !== undefined && g[y][x] !== PILAR) assert.notEqual(g[y][x], CAIXA, `(${x},${y})`);
    }
  }
  assert.ok(g.flat().filter((c) => c === CAIXA).length > 20);
});

test("sala: até 4 jogadores, cada um num canto; id repetido e quinto jogador são recusados", () => {
  const e = criarSala(criarSorteio(1));
  assert.equal(entrar(e, "a", "A"), "ok");
  assert.equal(entrar(e, "a", "Outro"), "repetido");
  for (const id of ["b", "c", "d"]) assert.equal(entrar(e, id, id.toUpperCase()), "ok");
  assert.equal(entrar(e, "e", "E"), "cheia");
  assert.equal(e.jogadores.length, MAX_JOGADORES);
  assert.deepEqual(e.jogadores.map((j) => [j.x, j.y]), CANTOS.map((c) => [...c]));
  sair(e, "b");
  assert.equal(entrar(e, "f", "F"), "ok");
  assert.equal(achar(e, "f")?.slot, 1, "ocupa a vaga que ficou livre");
});

test("sozinho a sala é treino: anda e solta bomba, sem rodada", () => {
  const e = criarSala(criarSorteio(2));
  entrar(e, "ana", "Ana");
  for (let y = 1; y < LINHAS - 1; y++) for (let x = 1; x < COLUNAS - 1; x++) if (!(x % 2 === 0 && y % 2 === 0)) e.grade[y][x] = VAZIO;
  definirDirecao(e, "ana", 1, 0);
  passo(e, 16);
  assert.equal(achar(e, "ana")?.x, 2);
  assert.equal(e.fase, "espera");
  assert.equal(soltarBomba(e, "ana"), true);
  passo(e, PAVIO_MS);
  assert.ok(e.chamas.length > 0);
  assert.equal(achar(e, "ana")?.vidas, VIDAS_RODADA, "no treino a chama não machuca");
});

test("com dois jogadores começa a rodada: contagem sem movimento, depois valendo", () => {
  const e = criarSala(criarSorteio(4));
  entrar(e, "ana", "Ana");
  entrar(e, "beto", "Beto");
  passo(e, 1);
  assert.equal(e.fase, "contagem");
  assert.equal(e.rodada, 1);
  definirDirecao(e, "ana", 1, 0);
  passo(e, 500);
  assert.equal(achar(e, "ana")?.x, 1, "parado na contagem");
  passo(e, CONTAGEM_MS);
  assert.equal(e.fase, "jogando");
});

test("movimento: um passo por intervalo, sem atravessar pilar, caixa nem bomba", () => {
  const e = partida();
  definirDirecao(e, "ana", 1, 0);
  passo(e, 1);
  assert.equal(achar(e, "ana")?.x, 2);
  passo(e, PASSO_VERSUS_MS - 2);
  assert.equal(achar(e, "ana")?.x, 2, "ainda no intervalo");
  passo(e, 5);
  assert.equal(achar(e, "ana")?.x, 3);
  definirDirecao(e, "ana", 0, 1); // (3,2) é livre
  passo(e, PASSO_VERSUS_MS);
  definirDirecao(e, "ana", -1, 0); // (2,2) é pilar
  const antes = achar(e, "ana")!.x;
  passo(e, PASSO_VERSUS_MS);
  assert.equal(achar(e, "ana")?.x, antes);
  e.grade[3][4] = CAIXA;
  definirDirecao(e, "ana", 1, 0);
  passo(e, PASSO_VERSUS_MS);
  assert.equal(achar(e, "ana")?.x, 3, "caixa bloqueia");
});

test("bombas: no máximo duas por jogador, uma por casa; a casa da bomba bloqueia", () => {
  const e = partida();
  assert.equal(soltarBomba(e, "ana"), true);
  assert.equal(soltarBomba(e, "ana"), false, "mesma casa");
  definirDirecao(e, "ana", 1, 0);
  passo(e, 1);
  assert.equal(soltarBomba(e, "ana"), true);
  definirDirecao(e, "ana", 1, 0);
  passo(e, PASSO_VERSUS_MS);
  assert.equal(e.bombas.filter((b) => b.dono === "ana").length, MAX_BOMBAS_POR_JOGADOR);
  assert.equal(soltarBomba(e, "ana"), false, "limite");
  definirDirecao(e, "ana", -1, 0);
  passo(e, PASSO_VERSUS_MS);
  assert.equal(achar(e, "ana")?.x, 3, "não volta para a casa de uma bomba");
});

test("a bomba de um machuca o outro: perde vida, volta ao canto protegido, e o dono pontua", () => {
  const e = partida();
  const beto = achar(e, "beto")!;
  beto.x = 5; beto.y = 1;
  e.bombas.push({ x: 4, y: 1, ms: 1, dono: "ana" });
  passo(e, 1);
  assert.equal(beto.vidas, VIDAS_RODADA - 1);
  assert.deepEqual([beto.x, beto.y], [...CANTOS[1]]);
  assert.equal(beto.invulneravelMs, INVULNERAVEL_MS);
  assert.equal(achar(e, "ana")?.pontos, PONTOS_ACERTO);
  // protegido, não perde de novo na mesma chama
  e.chamas.push({ x: beto.x, y: beto.y, ms: CHAMA_MS, dono: "ana" });
  passo(e, 1);
  assert.equal(beto.vidas, VIDAS_RODADA - 1);
});

test("quem explode a si mesmo perde vida e não pontua", () => {
  const e = partida();
  const ana = achar(e, "ana")!;
  e.bombas.push({ x: ana.x, y: ana.y, ms: 1, dono: "ana" });
  passo(e, 1);
  assert.equal(ana.vidas, VIDAS_RODADA - 1);
  assert.equal(ana.pontos, 0);
});

test("a chama para no pilar, queima a primeira caixa (pontos para o dono) e detona bombas vizinhas", () => {
  const e = partida();
  for (const id of ["ana", "beto"]) { achar(e, id)!.x = 11; achar(e, id)!.y = 9; }
  e.grade[3][1] = CAIXA;            // na linha da bomba da Ana, para baixo
  e.grade[1][5] = CAIXA;            // na linha da bomba do Beto, para a direita
  e.grade[3][3] = CAIXA;            // na linha da bomba do Beto, para baixo
  e.bombas.push({ x: 1, y: 1, ms: 1, dono: "ana" }, { x: 3, y: 1, ms: PAVIO_MS, dono: "beto" });
  passo(e, 1);
  assert.equal(e.bombas.length, 0, "a bomba do Beto estava no alcance da Ana e estourou em cadeia");
  assert.equal(e.grade[3][1], VAZIO);
  assert.equal(e.grade[1][5], VAZIO);
  assert.equal(e.grade[3][3], VAZIO);
  assert.equal(achar(e, "ana")?.pontos, PONTOS_CAIXA_V, "só a caixa da bomba dela");
  assert.equal(achar(e, "beto")?.pontos, PONTOS_CAIXA_V * 2, "as duas da bomba dele, que estourou em cadeia");
  assert.ok(!e.chamas.some((c) => c.x === 2 && c.y === 2), "pilar não pega fogo");
});

test("a chama nasce com a duração inteira mesmo em passo grande e some depois", () => {
  const e = criarSala(criarSorteio(2));
  entrar(e, "ana", "Ana");
  soltarBomba(e, "ana");
  passo(e, PAVIO_MS + 1);
  assert.ok(e.chamas.length > 0);
  passo(e, CHAMA_MS + 1);
  assert.equal(e.chamas.length, 0);
});

test("eliminação e vitória: o último vivo ganha pontos e vitória; depois nova rodada", () => {
  const e = partida();
  const beto = achar(e, "beto")!;
  beto.vidas = 1; beto.x = 5; beto.y = 1;
  e.bombas.push({ x: 4, y: 1, ms: 1, dono: "ana" });
  passo(e, 1);
  assert.equal(beto.vivo, false);
  assert.equal(beto.vidas, 0);
  assert.equal(e.fase, "fim_rodada");
  assert.equal(e.vencedor, "ana");
  assert.equal(achar(e, "ana")?.vitorias, 1);
  assert.equal(achar(e, "ana")?.pontos, PONTOS_ACERTO + PONTOS_VITORIA);
  passo(e, FIM_RODADA_MS);
  assert.equal(e.fase, "contagem");
  assert.equal(e.rodada, 2);
  assert.equal(beto.vivo, true);
  assert.equal(beto.vidas, VIDAS_RODADA);
  assert.equal(achar(e, "ana")?.vitorias, 1, "vitórias acumulam na sala");
});

test("empate (todos caem juntos): rodada acaba sem vencedor", () => {
  const e = partida();
  const ana = achar(e, "ana")!; const beto = achar(e, "beto")!;
  ana.vidas = 1; beto.vidas = 1; ana.x = 5; ana.y = 1; beto.x = 6; beto.y = 1;
  e.bombas.push({ x: 5, y: 1, ms: 1, dono: "ana" });
  passo(e, 1);
  assert.equal(e.fase, "fim_rodada");
  assert.equal(e.vencedor, null);
});

test("quem entra no meio da rodada espera a próxima; quem sai deixa a sala em treino", () => {
  const e = partida();
  assert.equal(entrar(e, "cris", "Cris"), "ok");
  assert.equal(achar(e, "cris")?.vivo, false);
  soltarBomba(e, "cris");
  assert.equal(e.bombas.length, 0, "espectador não solta bomba");
  sair(e, "cris");
  sair(e, "beto");
  passo(e, 1);
  assert.equal(e.fase, "espera");
  assert.equal(achar(e, "ana")?.vivo, true);
});

test("direção inválida é ignorada", () => {
  const e = partida();
  definirDirecao(e, "ana", 1, 1);
  definirDirecao(e, "ana", 5, 0);
  definirDirecao(e, "ninguem", 1, 0);
  assert.deepEqual([achar(e, "ana")?.dx, achar(e, "ana")?.dy], [0, 0]);
});
