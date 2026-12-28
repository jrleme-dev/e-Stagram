// Busca e calendário da lista de Eventos (ticket 67). Funções puras: o que aparece vem sempre do servidor
// (já autorizado pelo banco); aqui só se filtra o que a pessoa já pode ver. Datas em AAAA-MM-DD (Brasília).
import { dataSP } from "./tipos.ts";

/** Minúsculas, sem acento e sem espaços nas pontas: "Café " e "cafe" se encontram. */
export function normalizarBusca(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export const BUSCA_MAX = 60;

type Pesquisavel = { titulo: string; local: string; inicio: string };

/** Filtra por texto (título ou local) e/ou pelo dia de início. Sem filtro, devolve a mesma lista. */
export function filtrarEventos<T extends Pesquisavel>(itens: T[], busca: string, dia: string | null): T[] {
  const b = normalizarBusca(busca.slice(0, BUSCA_MAX));
  if (!b && !dia) return itens;
  return itens.filter((e) => (!dia || dataSP(e.inicio) === dia) && (!b || normalizarBusca(`${e.titulo} ${e.local}`).includes(b)));
}

/** Conjunto dos dias (AAAA-MM-DD) em que algum evento começa. */
export function diasComEvento(itens: Array<{ inicio: string }>): Set<string> {
  return new Set(itens.map((e) => dataSP(e.inicio)));
}

const MES_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
export const mesValido = (m: string) => MES_RE.test(m);

/** Mês (AAAA-MM) somado de `n` meses. */
export function somarMeses(mes: string, n: number): string {
  const m = MES_RE.exec(mes);
  if (!m) return mes;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** Mês aberto no calendário: o atual, se tiver evento; senão o do primeiro evento da lista; senão o atual. */
export function mesInicial(itens: Array<{ inicio: string }>, agoraIso: string): string {
  const atual = dataSP(agoraIso).slice(0, 7);
  if (itens.some((e) => dataSP(e.inicio).startsWith(atual))) return atual;
  return itens.length > 0 ? dataSP(itens[0].inicio).slice(0, 7) : atual;
}

export type DiaDoMes = { data: string; numero: number };

/** Grade de um mês: quantos espaços vazios antes do dia 1 (domingo = 0) e os dias. */
export function gradeDoMes(mes: string): { vazios: number; dias: DiaDoMes[] } {
  const m = MES_RE.exec(mes);
  if (!m) return { vazios: 0, dias: [] };
  const ano = Number(m[1]);
  const mm = Number(m[2]);
  const vazios = new Date(Date.UTC(ano, mm - 1, 1)).getUTCDay();
  const total = new Date(Date.UTC(ano, mm, 0)).getUTCDate();
  const dias: DiaDoMes[] = [];
  for (let d = 1; d <= total; d++) dias.push({ data: `${mes}-${String(d).padStart(2, "0")}`, numero: d });
  return { vazios, dias };
}

const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "Janeiro de 2027". */
export function rotuloMes(mes: string): string {
  const m = MES_RE.exec(mes);
  if (!m) return mes;
  const nome = NOMES_MES[Number(m[2]) - 1];
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${m[1]}`;
}

/** "06/01" a partir de AAAA-MM-DD. */
export const diaCurto = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
