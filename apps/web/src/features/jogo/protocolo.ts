// Protocolo da sala versus (canal de broadcast + presence). TUDO o que chega de outro jogador é entrada não confiável:
// aqui ficam o apelido, os ids, os comandos e o estado completo (snapshot), sempre validados por formato, tamanho e faixa.
// Lógica pura, sem rede nem DOM.
import { COLUNAS, LINHAS, type Sorteio } from "./motor.ts";
import { CANTOS, FIM_RODADA_MS, CONTAGEM_MS, MAX_JOGADORES, type Estado, type Fase, type Jogador } from "./versus.ts";

export const EVENTO_COMANDO = "c";
export const EVENTO_ESTADO = "s";
export const INTERVALO_ESTADO_MS = 125; // 8 por segundo: com 4 jogadores cabe folgado nos 100 msg/s do plano gratuito
export const LIMITE_COMANDOS_POR_S = 20;
export const MAX_BYTES_ESTADO = 6000;

const FASES: readonly Fase[] = ["espera", "contagem", "jogando", "fim_rodada"];
const ID_OK = /^[a-z0-9]{6,12}$/;

export type Presenca = { id: string; apelido: string; entrou: number };

export function idValido(v: unknown): v is string {
  return typeof v === "string" && ID_OK.test(v);
}

// Apelido livre: 2 a 12 caracteres (letras, números, espaço, ponto, hífen e sublinhado), sem espaços repetidos nas pontas.
// Devolve null se não servir. Nunca vira HTML (a tela desenha em canvas e em texto do React).
export function limparApelido(bruto: unknown): string | null {
  if (typeof bruto !== "string" || bruto.length > 60) return null;
  const t = bruto.normalize("NFC").replace(/\s+/g, " ").trim();
  const n = Array.from(t).length;
  if (n < 2 || n > 12) return null;
  if (!/^[\p{L}\p{N} ._-]+$/u.test(t)) return null;
  if (!/[\p{L}\p{N}]/u.test(t)) return null;
  return t;
}

export function apelidoPadrao(id: string): string {
  return `Jogador ${id.slice(0, 3)}`;
}

export function novoId(sorteio: Sorteio = Math.random): string {
  let s = "";
  while (s.length < 8) s += Math.floor(sorteio() * 36).toString(36);
  return s;
}

// Lê a lista de presença (de qualquer fonte) com desconfiança e devolve só entradas válidas, sem repetir id,
// na ordem de chegada (a mais antiga primeiro; empate pelo id). O primeiro é o host.
export function lerPresencas(bruto: unknown): Presenca[] {
  if (!Array.isArray(bruto)) return [];
  const vistos = new Set<string>();
  const saida: Presenca[] = [];
  for (const item of bruto.slice(0, 200)) {
    if (typeof item !== "object" || item === null) continue;
    const o = item as Record<string, unknown>;
    if (!idValido(o.id) || vistos.has(o.id)) continue;
    if (typeof o.entrou !== "number" || !Number.isFinite(o.entrou) || o.entrou < 0 || o.entrou > 4e12) continue;
    vistos.add(o.id);
    saida.push({ id: o.id, apelido: limparApelido(o.apelido) ?? apelidoPadrao(o.id), entrou: Math.floor(o.entrou) });
  }
  return saida.sort((a, b) => a.entrou - b.entrou || (a.id < b.id ? -1 : 1));
}

export function eleitoHost(presencas: Presenca[]): string | null {
  return presencas[0]?.id ?? null;
}

// --- Comandos (cliente -> host) ---
export type Comando = { id: string; dx?: number; dy?: number; bomba?: boolean };

export function lerComando(bruto: unknown): Comando | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const o = bruto as Record<string, unknown>;
  if (!idValido(o.id)) return null;
  const temDir = o.dx !== undefined || o.dy !== undefined;
  if (temDir) {
    if (![-1, 0, 1].includes(o.dx as number) || ![-1, 0, 1].includes(o.dy as number)) return null;
    if (Math.abs(o.dx as number) + Math.abs(o.dy as number) > 1) return null;
  }
  if (o.bomba !== undefined && o.bomba !== true) return null;
  if (!temDir && o.bomba !== true) return null;
  return { id: o.id, ...(temDir ? { dx: o.dx as number, dy: o.dy as number } : {}), ...(o.bomba ? { bomba: true } : {}) };
}

// Limite de comandos por jogador (janela deslizante de 1 s), para um cliente malicioso não afogar o host.
export function criarLimitador(porSegundo: number = LIMITE_COMANDOS_POR_S) {
  const janelas = new Map<string, number[]>();
  return (id: string, agoraMs: number): boolean => {
    const recentes = (janelas.get(id) ?? []).filter((t) => agoraMs - t < 1000);
    if (recentes.length >= porSegundo) { janelas.set(id, recentes); return false; }
    recentes.push(agoraMs);
    janelas.set(id, recentes);
    if (janelas.size > 64) for (const k of janelas.keys()) { if (!(janelas.get(k) ?? []).some((t) => agoraMs - t < 1000)) janelas.delete(k); }
    return true;
  };
}

// --- Estado completo (host -> todos) ---
export type Snapshot = {
  h: string; n: number; f: number; fm: number; r: number; v: string | null; g: string;
  j: Array<[string, string, number, number, number, number, number, number, number, number, number, number, number]>;
  b: Array<[number, number, number, string]>;
  c: Array<[number, number, number, string]>;
};

export function criarSnapshot(e: Estado, host: string, n: number): Snapshot {
  return {
    h: host, n, f: FASES.indexOf(e.fase), fm: Math.max(0, Math.round(e.faseMs)), r: e.rodada, v: e.vencedor,
    g: e.grade.map((l) => l.join("")).join(""),
    j: e.jogadores.map((p) => [p.id, p.apelido, p.slot, p.x, p.y, p.vidas, p.pontos, p.vitorias, p.vivo ? 1 : 0, Math.round(p.esperaMs), Math.round(p.invulneravelMs), p.dx, p.dy]),
    b: e.bombas.map((o) => [o.x, o.y, Math.round(o.ms), o.dono]),
    c: e.chamas.map((o) => [o.x, o.y, Math.round(o.ms), o.dono]),
  };
}

const inteiro = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

// Valida o snapshot recebido; devolve o Snapshot (formato idêntico) ou null. Sem confiança em nenhum campo.
export function lerSnapshot(bruto: unknown): Snapshot | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const o = bruto as Record<string, unknown>;
  try {
    if (JSON.stringify(bruto).length > MAX_BYTES_ESTADO) return null;
  } catch {
    return null;
  }
  if (!idValido(o.h) || !inteiro(o.n, 0, 1e9) || !inteiro(o.f, 0, 3) || !inteiro(o.fm, 0, 60000) || !inteiro(o.r, 0, 1e6)) return null;
  if (o.v !== null && !idValido(o.v)) return null;
  if (typeof o.g !== "string" || o.g.length !== COLUNAS * LINHAS || !/^[012]+$/.test(o.g)) return null;
  if (!Array.isArray(o.j) || o.j.length > MAX_JOGADORES || !Array.isArray(o.b) || o.b.length > 16 || !Array.isArray(o.c) || o.c.length > 120) return null;
  const ids = new Set<string>();
  const slots = new Set<number>();
  const j: Snapshot["j"] = [];
  for (const p of o.j) {
    if (!Array.isArray(p) || p.length !== 13) return null;
    const [id, apelido, slot, x, y, vidas, pontos, vitorias, vivo, espera, invul, dx, dy] = p as unknown[];
    if (!idValido(id) || ids.has(id) || limparApelido(apelido) !== apelido) return null;
    if (!inteiro(slot, 0, MAX_JOGADORES - 1) || slots.has(slot)) return null;
    if (!inteiro(x, 0, COLUNAS - 1) || !inteiro(y, 0, LINHAS - 1) || !inteiro(vidas, 0, 9) || !inteiro(pontos, 0, 1e7) || !inteiro(vitorias, 0, 1e5)) return null;
    if (!inteiro(vivo, 0, 1) || !inteiro(espera, 0, 1000) || !inteiro(invul, 0, 5000) || !inteiro(dx, -1, 1) || !inteiro(dy, -1, 1)) return null;
    ids.add(id); slots.add(slot);
    j.push([id, apelido as string, slot, x, y, vidas, pontos, vitorias, vivo, espera, invul, dx, dy]);
  }
  const lerLista = (lista: unknown[], maxMs: number): Array<[number, number, number, string]> | null => {
    const saida: Array<[number, number, number, string]> = [];
    for (const it of lista) {
      if (!Array.isArray(it) || it.length !== 4) return null;
      const [x, y, ms, dono] = it as unknown[];
      if (!inteiro(x, 0, COLUNAS - 1) || !inteiro(y, 0, LINHAS - 1) || !inteiro(ms, 0, maxMs) || !idValido(dono)) return null;
      saida.push([x, y, ms, dono]);
    }
    return saida;
  };
  const b = lerLista(o.b, 5000);
  const c = lerLista(o.c, 1000);
  if (!b || !c) return null;
  return { h: o.h, n: o.n as number, f: o.f as number, fm: o.fm as number, r: o.r as number, v: o.v as string | null, g: o.g, j, b, c };
}

// Snapshot -> Estado (para desenhar, ou para um novo host continuar de onde o anterior parou).
export function estadoDeSnapshot(s: Snapshot, sorteio: Sorteio = Math.random): Estado {
  const grade: number[][] = [];
  for (let y = 0; y < LINHAS; y++) grade.push(Array.from(s.g.slice(y * COLUNAS, (y + 1) * COLUNAS), (ch) => Number(ch)));
  const jogadores: Jogador[] = s.j.map(([id, apelido, slot, x, y, vidas, pontos, vitorias, vivo, esperaMs, invulneravelMs, dx, dy]) => (
    { id, apelido, slot, x, y, vidas, pontos, vitorias, vivo: vivo === 1, esperaMs, invulneravelMs, dx, dy }));
  return {
    grade, jogadores, bombas: s.b.map(([x, y, ms, dono]) => ({ x, y, ms, dono })), chamas: s.c.map(([x, y, ms, dono]) => ({ x, y, ms, dono })),
    fase: FASES[s.f], faseMs: s.fm, rodada: s.r, vencedor: s.v, sorteio,
  };
}

// Contagem regressiva em segundos inteiros para a tela (null fora da contagem).
export function segundosRestantes(e: Pick<Estado, "fase" | "faseMs">): number | null {
  if (e.fase !== "contagem") return null;
  return Math.max(1, Math.ceil(Math.min(e.faseMs, CONTAGEM_MS) / 1000));
}

export function rotuloFase(e: Pick<Estado, "fase" | "jogadores">): string {
  if (e.fase === "espera") return e.jogadores.length < 2 ? "Aguardando outra pessoa (treino livre)" : "Preparando…";
  if (e.fase === "contagem") return "Prepare-se!";
  if (e.fase === "fim_rodada") return "Fim da rodada";
  return "Valendo!";
}

export { CANTOS, FIM_RODADA_MS };
