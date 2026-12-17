// Enquetes em posts. Os números e a permissão de ver o resultado vêm do banco; aqui só o formato e a apresentação.
export type OpcaoEnquete = { id: string; posicao: number; texto: string; votos: number | null };
export type EnqueteView = {
  encerraEm: string;
  encerrada: boolean;
  total: number;
  meuVoto: string | null;
  opcoes: OpcaoEnquete[];
};

export const OPCOES_MIN = 2;
export const OPCOES_MAX = 4;
export const LIMITE_OPCAO = 40;
export const DURACOES = [
  { min: 60, rotulo: "1 hora" },
  { min: 360, rotulo: "6 horas" },
  { min: 1440, rotulo: "1 dia" },
  { min: 4320, rotulo: "3 dias" },
  { min: 10080, rotulo: "7 dias" },
] as const;
export const DURACAO_PADRAO = 1440;
export const duracaoValida = (m: number) => DURACOES.some((d) => d.min === m);

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROLE = /[\u0000-\u001f\u007f]/;
const pontos = (t: string) => Array.from(t).length;

/** Valida as opções digitadas (as vazias são ignoradas). Devolve a lista limpa ou a mensagem de erro. */
export function validarOpcoes(brutas: string[]): { ok: true; opcoes: string[] } | { ok: false; erro: string } {
  const opcoes = brutas.map((o) => o.trim().replace(/\s+/g, " ")).filter((o) => o.length > 0);
  if (opcoes.length < OPCOES_MIN) return { ok: false, erro: "A enquete precisa de pelo menos 2 opções." };
  if (opcoes.length > OPCOES_MAX) return { ok: false, erro: "No máximo 4 opções." };
  if (opcoes.some((o) => pontos(o) > LIMITE_OPCAO || CONTROLE.test(o))) return { ok: false, erro: `Cada opção pode ter até ${LIMITE_OPCAO} caracteres.` };
  if (new Set(opcoes.map((o) => o.toLowerCase())).size !== opcoes.length) return { ok: false, erro: "As opções não podem se repetir." };
  return { ok: true, opcoes };
}

/** Lê o JSON do banco com desconfiança; qualquer coisa fora do formato vira null (o post aparece sem enquete). */
export function lerEnquete(bruto: unknown): EnqueteView | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const o = bruto as Record<string, unknown>;
  if (typeof o.encerra_em !== "string" || Number.isNaN(Date.parse(o.encerra_em)) || typeof o.encerrada !== "boolean") return null;
  if (typeof o.total !== "number" || !Number.isInteger(o.total) || o.total < 0) return null;
  const meu = o.meu_voto === null || o.meu_voto === undefined ? null : o.meu_voto;
  if (meu !== null && (typeof meu !== "string" || !RE_UUID.test(meu))) return null;
  if (!Array.isArray(o.opcoes) || o.opcoes.length < OPCOES_MIN || o.opcoes.length > OPCOES_MAX) return null;
  const opcoes: OpcaoEnquete[] = [];
  for (const x of o.opcoes) {
    if (typeof x !== "object" || x === null) return null;
    const op = x as Record<string, unknown>;
    const votos = op.votos === null || op.votos === undefined ? null : op.votos;
    if (typeof op.id !== "string" || !RE_UUID.test(op.id) || typeof op.texto !== "string" || op.texto.length > 200 || typeof op.posicao !== "number") return null;
    if (votos !== null && (typeof votos !== "number" || !Number.isInteger(votos) || votos < 0)) return null;
    opcoes.push({ id: op.id, posicao: op.posicao, texto: op.texto, votos });
  }
  return { encerraEm: o.encerra_em, encerrada: o.encerrada, total: o.total, meuVoto: meu, opcoes };
}

/** Percentuais inteiros que somam 100 (maior resto). Sem votos, tudo 0. */
export function percentuais(votos: number[]): number[] {
  const total = votos.reduce((a, b) => a + b, 0);
  if (total === 0) return votos.map(() => 0);
  const brutos = votos.map((v) => (v * 100) / total);
  const base = brutos.map(Math.floor);
  let falta = 100 - base.reduce((a, b) => a + b, 0);
  const ordem = brutos.map((b, i) => ({ i, r: b - Math.floor(b) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const { i } of ordem) {
    if (falta <= 0) break;
    base[i]++;
    falta--;
  }
  return base;
}

/** "Encerra em 3 h", "Encerra em 12 min", "Encerrada". */
export function restante(encerraEm: string, agora: number): string {
  const ms = Date.parse(encerraEm) - agora;
  if (ms <= 0) return "Encerrada";
  const min = Math.ceil(ms / 60000);
  if (min < 60) return `Encerra em ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `Encerra em ${h} h`;
  return `Encerra em ${Math.floor(h / 24)} dias`;
}

export const rotuloVotos = (n: number) => (n === 1 ? "1 voto" : `${n} votos`);
