// Modo versus da "Festa do Confete": uma sala única, até 4 jogadores na mesma arena; a bomba de um machuca os outros.
// Lógica pura (sem DOM, rede nem relógio próprio). Quem roda este motor é o "host" da sala (ver sala.ts); os demais
// só recebem o estado completo. O estado é mutável de propósito (roda a cada quadro); o sorteio é injetável nos testes.
import { ALCANCE, CAIXA, CHAMA_MS, COLUNAS, DIRECOES, INVULNERAVEL_MS, LINHAS, PAVIO_MS, PILAR, VAZIO, dentro, type Sorteio } from "./motor.ts";

export const MAX_JOGADORES = 4;
export const MAX_BOMBAS_POR_JOGADOR = 2;
export const VIDAS_RODADA = 3;
export const PASSO_VERSUS_MS = 150;
export const CONTAGEM_MS = 4000;
export const FIM_RODADA_MS = 5000;
export const PONTOS_CAIXA_V = 10;
export const PONTOS_ACERTO = 100;
export const PONTOS_VITORIA = 300;

export const CANTOS: ReadonlyArray<readonly [number, number]> = [
  [1, 1], [COLUNAS - 2, 1], [1, LINHAS - 2], [COLUNAS - 2, LINHAS - 2],
];

export type Fase = "espera" | "contagem" | "jogando" | "fim_rodada";
export type Jogador = {
  id: string; apelido: string; slot: number; x: number; y: number;
  vidas: number; pontos: number; vitorias: number; vivo: boolean;
  esperaMs: number; invulneravelMs: number; dx: number; dy: number;
};
export type Bomba = { x: number; y: number; ms: number; dono: string };
export type Chama = { x: number; y: number; ms: number; dono: string };
export type Estado = {
  grade: number[][]; jogadores: Jogador[]; bombas: Bomba[]; chamas: Chama[];
  fase: Fase; faseMs: number; rodada: number; vencedor: string | null; sorteio: Sorteio;
};

// Arena: bordas e pilares fixos; caixas ao acaso, deixando livre o canto de cada jogador e as duas casas vizinhas.
export function gerarArena(sorteio: Sorteio): number[][] {
  const seguro = (x: number, y: number) => CANTOS.some(([cx, cy]) => Math.abs(x - cx) + Math.abs(y - cy) <= 2);
  const grade: number[][] = [];
  for (let y = 0; y < LINHAS; y++) {
    const linha: number[] = [];
    for (let x = 0; x < COLUNAS; x++) {
      const pilar = x === 0 || y === 0 || x === COLUNAS - 1 || y === LINHAS - 1 || (x % 2 === 0 && y % 2 === 0);
      linha.push(pilar ? PILAR : !seguro(x, y) && sorteio() < 0.6 ? CAIXA : VAZIO);
    }
    grade.push(linha);
  }
  return grade;
}

export function criarSala(sorteio: Sorteio = Math.random): Estado {
  return { grade: gerarArena(sorteio), jogadores: [], bombas: [], chamas: [], fase: "espera", faseMs: 0, rodada: 0, vencedor: null, sorteio };
}

export function achar(e: Estado, id: string): Jogador | undefined {
  return e.jogadores.find((j) => j.id === id);
}

function nascer(j: Jogador): void {
  const [x, y] = CANTOS[j.slot];
  j.x = x; j.y = y; j.dx = 0; j.dy = 0; j.esperaMs = 0; j.invulneravelMs = 0;
}

// Entra na sala: devolve "ok", "cheia" (já há 4) ou "repetido" (mesmo id). Quem chega no meio da rodada espera a próxima.
export function entrar(e: Estado, id: string, apelido: string): "ok" | "cheia" | "repetido" {
  if (achar(e, id)) return "repetido";
  if (e.jogadores.length >= MAX_JOGADORES) return "cheia";
  const ocupados = new Set(e.jogadores.map((j) => j.slot));
  const slot = [0, 1, 2, 3].find((s) => !ocupados.has(s)) ?? 0;
  const j: Jogador = {
    id, apelido, slot, x: 0, y: 0, vidas: VIDAS_RODADA, pontos: 0, vitorias: 0,
    vivo: e.fase === "espera" || e.fase === "contagem", esperaMs: 0, invulneravelMs: 0, dx: 0, dy: 0,
  };
  nascer(j);
  e.jogadores.push(j);
  return "ok";
}

export function sair(e: Estado, id: string): void {
  e.jogadores = e.jogadores.filter((j) => j.id !== id);
}

export function definirDirecao(e: Estado, id: string, dx: number, dy: number): void {
  const j = achar(e, id);
  if (!j) return;
  if (Math.abs(dx) + Math.abs(dy) > 1 || ![-1, 0, 1].includes(dx) || ![-1, 0, 1].includes(dy)) return;
  j.dx = dx; j.dy = dy;
}

function temBomba(e: Estado, x: number, y: number): boolean {
  return e.bombas.some((b) => b.x === x && b.y === y);
}

export function soltarBomba(e: Estado, id: string): boolean {
  const j = achar(e, id);
  if (!j || !j.vivo || (e.fase !== "espera" && e.fase !== "jogando")) return false;
  if (temBomba(e, j.x, j.y)) return false;
  if (e.bombas.filter((b) => b.dono === id).length >= MAX_BOMBAS_POR_JOGADOR) return false;
  e.bombas.push({ x: j.x, y: j.y, ms: PAVIO_MS, dono: id });
  return true;
}

function explodir(e: Estado, indice: number): void {
  const [b] = e.bombas.splice(indice, 1);
  const dono = achar(e, b.dono);
  const acender = (x: number, y: number) => {
    e.chamas.push({ x, y, ms: CHAMA_MS, dono: b.dono });
    for (const o of e.bombas) if (o.x === x && o.y === y) o.ms = 0; // reação em cadeia
  };
  acender(b.x, b.y);
  for (const d of DIRECOES) {
    for (let i = 1; i <= ALCANCE; i++) {
      const x = b.x + d.dx * i;
      const y = b.y + d.dy * i;
      if (!dentro(x, y) || e.grade[y][x] === PILAR) break;
      acender(x, y);
      if (e.grade[y][x] === CAIXA) {
        e.grade[y][x] = VAZIO;
        if (dono) dono.pontos += PONTOS_CAIXA_V;
        break;
      }
    }
  }
}

function novaRodada(e: Estado): void {
  e.grade = gerarArena(e.sorteio);
  e.bombas = [];
  e.chamas = [];
  e.vencedor = null;
  e.rodada += 1;
  for (const j of e.jogadores) {
    j.vidas = VIDAS_RODADA;
    j.vivo = true;
    nascer(j);
  }
  e.fase = "contagem";
  e.faseMs = CONTAGEM_MS;
}

function voltarParaEspera(e: Estado): void {
  e.grade = gerarArena(e.sorteio);
  e.bombas = [];
  e.chamas = [];
  e.vencedor = null;
  e.fase = "espera";
  e.faseMs = 0;
  for (const j of e.jogadores) {
    j.vidas = VIDAS_RODADA;
    j.vivo = true;
    nascer(j);
  }
}

function andar(e: Estado, j: Jogador): void {
  if (j.esperaMs > 0 || (j.dx === 0 && j.dy === 0)) return;
  const x = j.x + j.dx;
  const y = j.y + j.dy;
  if (!dentro(x, y) || e.grade[y][x] !== VAZIO || temBomba(e, x, y)) return;
  j.x = x; j.y = y;
  j.esperaMs = PASSO_VERSUS_MS;
}

function acertar(e: Estado, j: Jogador, chama: Chama): void {
  j.vidas -= 1;
  if (chama.dono !== j.id) {
    const autor = achar(e, chama.dono);
    if (autor) autor.pontos += PONTOS_ACERTO;
  }
  if (j.vidas <= 0) {
    j.vidas = 0;
    j.vivo = false;
    j.dx = 0; j.dy = 0;
  } else {
    nascer(j);
    j.invulneravelMs = INVULNERAVEL_MS;
  }
}

// Avança a sala `dtMs` milissegundos. Intervalos grandes (aba em segundo plano) são cortados por quem chama.
export function passo(e: Estado, dtMs: number): void {
  for (const j of e.jogadores) {
    j.esperaMs = Math.max(0, j.esperaMs - dtMs);
    j.invulneravelMs = Math.max(0, j.invulneravelMs - dtMs);
  }

  if (e.fase === "espera" && e.jogadores.length >= 2) novaRodada(e);

  if (e.fase === "contagem") {
    e.faseMs -= dtMs;
    if (e.jogadores.length < 2) voltarParaEspera(e);
    else if (e.faseMs <= 0) { e.fase = "jogando"; e.faseMs = 0; }
    return;
  }

  if (e.fase === "fim_rodada") {
    e.faseMs -= dtMs;
    if (e.faseMs <= 0) {
      if (e.jogadores.length >= 2) novaRodada(e);
      else voltarParaEspera(e);
    }
    return;
  }

  // "espera" (treino sozinho) e "jogando": andam, bombas e chamas valem; só em "jogando" a chama machuca.
  for (const j of e.jogadores) if (j.vivo) andar(e, j);
  // Chamas antigas envelhecem primeiro: as que nascem neste passo ficam com a duração inteira, mesmo com dt grande.
  for (const c of e.chamas) c.ms -= dtMs;
  e.chamas = e.chamas.filter((c) => c.ms > 0);
  for (const b of e.bombas) b.ms -= dtMs;
  for (let i = e.bombas.findIndex((b) => b.ms <= 0); i >= 0; i = e.bombas.findIndex((b) => b.ms <= 0)) explodir(e, i);

  if (e.fase !== "jogando") return;
  for (const j of e.jogadores) {
    if (!j.vivo || j.invulneravelMs > 0) continue;
    const chama = e.chamas.find((c) => c.x === j.x && c.y === j.y);
    if (chama) acertar(e, j, chama);
  }

  const vivos = e.jogadores.filter((j) => j.vivo);
  if (e.jogadores.length < 2) {
    voltarParaEspera(e);
  } else if (vivos.length <= 1) {
    const vencedor = vivos[0];
    if (vencedor) {
      vencedor.vitorias += 1;
      vencedor.pontos += PONTOS_VITORIA;
      e.vencedor = vencedor.id;
    }
    e.fase = "fim_rodada";
    e.faseMs = FIM_RODADA_MS;
    for (const j of e.jogadores) { j.dx = 0; j.dy = 0; }
  }
}
