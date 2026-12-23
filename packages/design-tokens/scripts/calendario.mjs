// Implementação de REFERÊNCIA do calendário festivo (ticket 51). Web e Android reimplementam a mesma regra e são
// conferidos contra a tabela gerada (dist/festivos-casos.json). Datas são sempre "AAAA-MM-DD" (calendário de Brasília);
// a aritmética usa UTC só para somar dias, nunca o fuso do aparelho.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
export const festivos = JSON.parse(readFileSync(join(aqui, "..", "festivos.json"), "utf8"));

const dia = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
export const somarDias = (d, n) => iso(dia(d) + n * 86_400_000);

/** Domingo de Páscoa (algoritmo gregoriano de Meeus/Jones/Butcher). */
export function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

/** n-ésimo dia da semana (0 = domingo) do mês. */
export function enesimo(ano, mes, diaSemana, n) {
  const primeiro = dia(`${ano}-${String(mes).padStart(2, "0")}-01`);
  const ds = new Date(primeiro).getUTCDay();
  const delta = (diaSemana - ds + 7) % 7;
  return iso(primeiro + (delta + 7 * (n - 1)) * 86_400_000);
}

/** Janela [inicio, fim] (inclusive) da data festiva que COMEÇA no ano dado (Ano Novo começa em 28/12 e termina em 01/01 do seguinte). */
export function janela(data, ano) {
  const r = data.regra;
  if (r.tipo === "fixa") {
    const inicio = `${ano}-${r.inicio}`;
    const virada = r.fim < r.inicio;
    return [inicio, `${virada ? ano + 1 : ano}-${r.fim}`];
  }
  if (r.tipo === "pascoa") {
    const p = pascoa(ano);
    return [somarDias(p, -r.antes), somarDias(p, r.depois)];
  }
  if (r.tipo === "enesimo") {
    const base = enesimo(ano, r.mes, r.diaSemana, r.n);
    return [somarDias(base, -r.antes), somarDias(base, r.depois)];
  }
  throw new Error(`regra desconhecida: ${r.tipo}`);
}

/**
 * Tema festivo padrão do dia (código, sem exceções do banco). `desligadas` = ids que o admin desligou neste ano.
 * Entre duas datas ativas, vale a que começou por último.
 */
export function festivoDoDia(hoje, desligadas = []) {
  const ano = +hoje.slice(0, 4);
  let escolhida = null;
  for (const data of festivos.datas) {
    if (desligadas.includes(data.id)) continue;
    for (const a of [ano - 1, ano]) {
      const [ini, fim] = janela(data, a);
      if (hoje >= ini && hoje <= fim && (!escolhida || ini > escolhida.ini)) escolhida = { id: data.id, ini, fim };
    }
  }
  return escolhida?.id ?? null;
}

/** Tabela de conferência: todas as janelas de cada ano, na ordem do arquivo. */
export function casos(de, ate) {
  const saida = [];
  for (let ano = de; ano <= ate; ano++) {
    for (const data of festivos.datas) {
      const [inicio, fim] = janela(data, ano);
      saida.push({ id: data.id, ano, inicio, fim });
    }
  }
  return saida;
}
