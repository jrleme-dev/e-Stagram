// Motor do jogo "Festa do Confete" (tela de manutenção). Lógica pura: sem DOM, sem rede, sem relógio próprio.
// Jogo original (grade, caixas de papel, bombas de confete e balões); não reproduz nome, personagens nem arte de terceiros.
// O estado é mutável de propósito (roda a cada quadro); o sorteio é injetável para os testes serem determinísticos.

export const COLUNAS = 13;
export const LINHAS = 11;
export const VAZIO = 0;
export const PILAR = 1;
export const CAIXA = 2;

export const PAVIO_MS = 2000;
export const CHAMA_MS = 400;
export const ALCANCE = 2;
export const MAX_BOMBAS = 2;
export const PASSO_JOGADOR_MS = 130;
export const INVULNERAVEL_MS = 1500;
export const VIDAS_INICIAIS = 3;
export const PONTOS_CAIXA = 10;
export const PONTOS_BALAO = 100;
export const PONTOS_FASE = 500;
export const MAX_INIMIGOS = 6;

export type Sorteio = () => number;
export type Direcao = { dx: number; dy: number };
export type Bomba = { x: number; y: number; ms: number };
export type Chama = { x: number; y: number; ms: number };
export type Balao = { x: number; y: number; esperaMs: number; dx: number; dy: number };
export type Fase = "jogando" | "fase_vencida" | "fim";

export type Estado = {
  grade: number[][];
  jogador: { x: number; y: number; esperaMs: number; invulneravelMs: number };
  bombas: Bomba[];
  chamas: Chama[];
  baloes: Balao[];
  pontos: number;
  vidas: number;
  nivel: number;
  fase: Fase;
  sorteio: Sorteio;
};

export const DIRECOES: readonly Direcao[] = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

// Gerador pequeno e determinístico (mulberry32) para fases reproduzíveis nos testes.
export function criarSorteio(semente: number): Sorteio {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dentro(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < COLUNAS && y < LINHAS;
}

export function quantosBaloes(nivel: number): number {
  return Math.min(MAX_INIMIGOS, 2 + nivel);
}

export function esperaBalaoMs(nivel: number): number {
  return Math.max(260, 520 - (nivel - 1) * 40);
}

function gerarGrade(sorteio: Sorteio): number[][] {
  const grade: number[][] = [];
  for (let y = 0; y < LINHAS; y++) {
    const linha: number[] = [];
    for (let x = 0; x < COLUNAS; x++) {
      const borda = x === 0 || y === 0 || x === COLUNAS - 1 || y === LINHAS - 1;
      const pilar = borda || (x % 2 === 0 && y % 2 === 0);
      // Canto inicial (1,1) e os dois vizinhos ficam livres: ninguém nasce preso nem na explosão da primeira bomba.
      const seguro = x + y <= 3;
      linha.push(pilar ? PILAR : !seguro && sorteio() < 0.55 ? CAIXA : VAZIO);
    }
    grade.push(linha);
  }
  return grade;
}

export function criarJogo(nivel = 1, sorteio: Sorteio = Math.random, vidas = VIDAS_INICIAIS, pontos = 0): Estado {
  const grade = gerarGrade(sorteio);
  const livres: Array<[number, number]> = [];
  for (let y = 1; y < LINHAS - 1; y++) {
    for (let x = 1; x < COLUNAS - 1; x++) {
      if (grade[y][x] !== PILAR && x + y >= 8) livres.push([x, y]);
    }
  }
  const baloes: Balao[] = [];
  const total = Math.min(quantosBaloes(nivel), livres.length);
  for (let i = 0; i < total; i++) {
    const [x, y] = livres.splice(Math.floor(sorteio() * livres.length), 1)[0];
    grade[y][x] = VAZIO;
    const d = DIRECOES[Math.floor(sorteio() * DIRECOES.length)];
    baloes.push({ x, y, esperaMs: esperaBalaoMs(nivel), dx: d.dx, dy: d.dy });
  }
  return {
    grade, jogador: { x: 1, y: 1, esperaMs: 0, invulneravelMs: 0 }, bombas: [], chamas: [], baloes,
    pontos, vidas, nivel, fase: "jogando", sorteio,
  };
}

export function proximaFase(e: Estado): Estado {
  return criarJogo(e.nivel + 1, e.sorteio, e.vidas, e.pontos + PONTOS_FASE);
}

function temBomba(e: Estado, x: number, y: number): boolean {
  return e.bombas.some((b) => b.x === x && b.y === y);
}

function livreParaAndar(e: Estado, x: number, y: number): boolean {
  return dentro(x, y) && e.grade[y][x] === VAZIO && !temBomba(e, x, y);
}

// Tenta andar uma casa. O intervalo entre passos é do motor (não do teclado), então segurar a tecla não acelera.
export function mover(e: Estado, dx: number, dy: number): boolean {
  if (e.fase !== "jogando" || e.jogador.esperaMs > 0) return false;
  if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
  const x = e.jogador.x + dx;
  const y = e.jogador.y + dy;
  if (!livreParaAndar(e, x, y)) return false;
  e.jogador.x = x;
  e.jogador.y = y;
  e.jogador.esperaMs = PASSO_JOGADOR_MS;
  return true;
}

export function colocarBomba(e: Estado): boolean {
  if (e.fase !== "jogando") return false;
  if (e.bombas.length >= MAX_BOMBAS || temBomba(e, e.jogador.x, e.jogador.y)) return false;
  e.bombas.push({ x: e.jogador.x, y: e.jogador.y, ms: PAVIO_MS });
  return true;
}

// Explode a bomba no índice dado; devolve as bombas atingidas pelas chamas (reação em cadeia).
function explodir(e: Estado, indice: number): void {
  const [b] = e.bombas.splice(indice, 1);
  const acender = (x: number, y: number) => {
    e.chamas.push({ x, y, ms: CHAMA_MS });
    // Bomba na casa em chamas explode no mesmo instante.
    for (const o of e.bombas) if (o.x === x && o.y === y) o.ms = 0;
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
        e.pontos += PONTOS_CAIXA;
        break; // a chama para na primeira caixa
      }
    }
  }
}

function emChama(e: Estado, x: number, y: number): boolean {
  return e.chamas.some((c) => c.x === x && c.y === y);
}

function perderVida(e: Estado): void {
  if (e.jogador.invulneravelMs > 0) return;
  e.vidas -= 1;
  if (e.vidas <= 0) {
    e.vidas = 0;
    e.fase = "fim";
    return;
  }
  // Volta ao canto inicial, piscando por um tempo; as bombas já acesas continuam valendo.
  e.jogador.x = 1;
  e.jogador.y = 1;
  e.jogador.invulneravelMs = INVULNERAVEL_MS;
}

function andarBalao(e: Estado, b: Balao): void {
  const livre = (dx: number, dy: number) => livreParaAndar(e, b.x + dx, b.y + dy);
  // Segue em frente; troca de rumo se bater ou, de vez em quando, por vontade própria.
  if (!livre(b.dx, b.dy) || e.sorteio() < 0.25) {
    const opcoes = DIRECOES.filter((d) => livre(d.dx, d.dy));
    if (opcoes.length === 0) return;
    const d = opcoes[Math.floor(e.sorteio() * opcoes.length)];
    b.dx = d.dx;
    b.dy = d.dy;
  }
  b.x += b.dx;
  b.y += b.dy;
}

// Avança o jogo `dtMs` milissegundos. Intervalos grandes (aba em segundo plano) são cortados por quem chama.
export function passo(e: Estado, dtMs: number): void {
  if (e.fase !== "jogando") return;
  e.jogador.esperaMs = Math.max(0, e.jogador.esperaMs - dtMs);
  e.jogador.invulneravelMs = Math.max(0, e.jogador.invulneravelMs - dtMs);

  // Chamas antigas envelhecem primeiro: as que nascem neste passo ficam com a duração inteira, mesmo com dt grande.
  for (const c of e.chamas) c.ms -= dtMs;
  e.chamas = e.chamas.filter((c) => c.ms > 0);

  for (const b of e.bombas) b.ms -= dtMs;
  // Explode as vencidas (e as acendidas em cadeia) até estabilizar.
  for (let i = e.bombas.findIndex((b) => b.ms <= 0); i >= 0; i = e.bombas.findIndex((b) => b.ms <= 0)) explodir(e, i);

  for (const b of e.baloes) {
    b.esperaMs -= dtMs;
    if (b.esperaMs <= 0) {
      b.esperaMs += esperaBalaoMs(e.nivel);
      andarBalao(e, b);
    }
  }

  const antes = e.baloes.length;
  e.baloes = e.baloes.filter((b) => !emChama(e, b.x, b.y));
  e.pontos += (antes - e.baloes.length) * PONTOS_BALAO;

  if (emChama(e, e.jogador.x, e.jogador.y) || e.baloes.some((b) => b.x === e.jogador.x && b.y === e.jogador.y)) perderVida(e);
  if (e.fase === "jogando" && e.baloes.length === 0) e.fase = "fase_vencida";
}
