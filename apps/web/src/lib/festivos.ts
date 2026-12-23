// Calendário dos temas festivos (ticket 51). Reimplementa scripts/calendario.mjs (referência em design-tokens) e é conferido
// contra ele nos testes. Datas são "AAAA-MM-DD" no calendário de Brasília; a conta de dias usa UTC só para somar, nunca o
// fuso do aparelho. Os dados (datas, regras, textos) vêm de festivos.json via arquivo gerado.
import { DATAS_FESTIVAS, type DataFestiva } from "@e-stagram/design-tokens/festivos.generated";

export type { DataFestiva };
export const FUSO = "America/Sao_Paulo";
export const CHAVE_PREFERENCIA_FESTIVO = "estagram-festivo";
/** "Efeitos decorativos" (51e): "0" = desligado (padrão ligado). Só vale com o tema festivo ligado. */
export const CHAVE_EFEITOS_FESTIVO = "estagram-festivo-efeitos";
/** "Remover animações" (51e): "1" = ligado (padrão desligado). Vale para o app todo. */
export const CHAVE_REMOVER_ANIMACOES = "estagram-quieto";

export type EstadoVisual = { tema: boolean; decoracao: boolean };
/**
 * Decisão única de aparência festiva (51e). Tema efetivo = preferência ligada + data festiva válida.
 * Decoração efetiva = tema efetivo + "Efeitos decorativos" ligado. Sem tema, a decoração nunca existe;
 * a escolha de efeitos fica guardada e volta quando o tema é religado.
 */
export function estadoVisual(festaValida: boolean, temaLigado: boolean, efeitosLigados: boolean): EstadoVisual {
  const tema = festaValida && temaLigado;
  return { tema, decoracao: tema && efeitosLigados };
}

/** Exceção criada pela Administração: data própria com uma das paletas aprovadas (nunca cor livre). */
export type FestivoExtra = { id: string; nome: string; saudacao: string | null; paleta: string; inicio: string; fim: string };
export type Excecoes = { desligadas: string[]; extras: FestivoExtra[] };
export const SEM_EXCECOES: Excecoes = { desligadas: [], extras: [] };

/** O tema do dia, já resolvido (padrão ou extra). */
export type FestivoDoDia = {
  /** Chave única para dispensa: "natal" ou "extra:<uuid>". */
  chave: string;
  /** Paleta aplicada em <html data-festivo>. */
  paleta: string;
  nome: string;
  saudacao: string | null;
  apoio: string | null;
  /** Há faixa (padrão: a data tem faixa; extra: só se a Administração escreveu a saudação). */
  banner: boolean;
  inicio: string;
  fim: string;
};

const MS = 86_400_000;
const dia = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const somarDias = (d: string, n: number) => iso(dia(d) + n * MS);
export const dataValida = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && iso(dia(d)) === d;

/** Data civil de hoje em Brasília. */
export function hojeBrasilia(agora: Date = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
  return dataValida(p) ? p : iso(agora.getTime());
}

/** Domingo de Páscoa (Meeus/Jones/Butcher). */
export function pascoa(ano: number): string {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

/** n-ésimo dia da semana (0 = domingo) do mês. */
export function enesimo(ano: number, mes: number, diaSemana: number, n: number): string {
  const primeiro = dia(`${ano}-${String(mes).padStart(2, "0")}-01`);
  const delta = (diaSemana - new Date(primeiro).getUTCDay() + 7) % 7;
  return iso(primeiro + (delta + 7 * (n - 1)) * MS);
}

/** Janela [início, fim] (inclusive) da data que COMEÇA no ano dado. */
export function janela(data: DataFestiva, ano: number): [string, string] {
  const r = data.regra;
  if (r.tipo === "fixa") return [`${ano}-${r.inicio}`, `${r.fim < r.inicio ? ano + 1 : ano}-${r.fim}`];
  if (r.tipo === "pascoa") {
    const p = pascoa(ano);
    return [somarDias(p, -r.antes), somarDias(p, r.depois)];
  }
  const base = enesimo(ano, r.mes, r.diaSemana, r.n);
  return [somarDias(base, -r.antes), somarDias(base, r.depois)];
}

/** Chave de "desligada neste ano": id da data e ano em que a janela começa. */
export const chaveDesligada = (id: string, anoInicio: number) => `${id}:${anoInicio}`;

/**
 * Tema do dia. A extra da Administração vence a padrão; entre duas padrão vale a que começou por último.
 * Qualquer exceção malformada é ignorada (nunca quebra a tela): o pior caso é cair no calendário do código.
 */
export function festivoDoDia(hoje: string, ex: Excecoes = SEM_EXCECOES): FestivoDoDia | null {
  if (!dataValida(hoje)) return null;
  const ano = +hoje.slice(0, 4);
  let melhor: { d: DataFestiva; ini: string; fim: string } | null = null;
  for (const d of DATAS_FESTIVAS) {
    for (const a of [ano - 1, ano]) {
      if (ex.desligadas.includes(chaveDesligada(d.id, a))) continue;
      const [ini, fim] = janela(d, a);
      if (hoje >= ini && hoje <= fim && (!melhor || ini > melhor.ini)) melhor = { d, ini, fim };
    }
  }
  let extra: FestivoExtra | null = null;
  for (const e of ex.extras) {
    if (!dataValida(e.inicio) || !dataValida(e.fim) || !DATAS_FESTIVAS.some((d) => d.id === e.paleta)) continue;
    if (hoje >= e.inicio && hoje <= e.fim && (!extra || e.inicio > extra.inicio)) extra = e;
  }
  if (extra) {
    const saud = extra.saudacao?.trim() || null;
    return { chave: `extra:${extra.id}`, paleta: extra.paleta, nome: extra.nome, saudacao: saud, apoio: null, banner: saud !== null, inicio: extra.inicio, fim: extra.fim };
  }
  if (!melhor) return null;
  const { d, ini, fim } = melhor;
  return { chave: d.id, paleta: d.id, nome: d.nome, saudacao: d.saudacao, apoio: d.apoio, banner: d.banner, inicio: ini, fim };
}

/** Chave de dispensa da faixa: por conta, por data e pelo ano em que o período começa (vale também em 1º de janeiro). */
export const chaveDispensa = (uid: string, f: FestivoDoDia) => `estagram-festivo-dispensa:${uid}:${f.chave}:${f.inicio.slice(0, 4)}`;

/** Aceita só o que a tela sabe usar; qualquer coisa fora do formato vira "sem exceções". */
export function lerExcecoes(bruto: unknown): Excecoes {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const desligadas = Array.isArray(o.desligadas) ? o.desligadas.filter((x): x is string => typeof x === "string" && /^[A-Za-z]{2,20}:\d{4}$/.test(x)).slice(0, 80) : [];
  const extras: FestivoExtra[] = [];
  if (Array.isArray(o.extras)) {
    for (const e of o.extras.slice(0, 40)) {
      const x = (e && typeof e === "object" ? e : {}) as Record<string, unknown>;
      if (typeof x.id === "string" && /^[0-9a-f-]{36}$/i.test(x.id) && typeof x.nome === "string" && typeof x.paleta === "string"
          && dataValida(x.inicio) && dataValida(x.fim) && DATAS_FESTIVAS.some((d) => d.id === x.paleta)) {
        extras.push({ id: x.id, nome: x.nome.slice(0, 40), paleta: x.paleta, inicio: x.inicio, fim: x.fim,
          saudacao: typeof x.saudacao === "string" && x.saudacao.trim() ? x.saudacao.trim().slice(0, 60) : null });
      }
    }
  }
  return { desligadas, extras };
}
