// Agrupamento do texto do PDF em linhas e colunas, e emenda de linhas (com conserto de hífen de quebra).
// Tudo aqui é puro: recebe o modelo de dados (modelo.ts) e devolve texto. O conteúdo do PDF é sempre dado.
import type { PaginaPdf, Trecho } from "./modelo.ts";

export type Linha = {
  pagina: number;
  coluna: 0 | 1;
  x: number; // início (esquerda)
  x1: number; // fim (direita)
  y: number; // linha de base
  h: number; // altura da fonte
  texto: string;
  negrito: boolean;
  italico: boolean;
  titulo: boolean; // fonte de título/seção (Futura)
  marcador: boolean; // começou com glifo de marcador de lista
  item?: number; // preenchido pelo leitor da Diária: índice do item a que a linha pertence
};

const SEM_PREFIXO = /^[A-Z]{6}\+/;
export const nomeFonte = (f: string) => f.replace(SEM_PREFIXO, "");
const NEGRITO = /bold|black|heavy|demi/i;
const ITALICO = /italic|oblique/i;
const TITULO = /futura/i;

const MARCADORES = /^[\u2022\u25CF\u25AA\u25A0\u25E6\u00B7\u2219\u25CB\u2023\u2043\uE000-\uF8FF]+\s*/u;
const INVISIVEIS = /[\u00AD\u200B-\u200F\u2060\uFEFF]/g;
// biome-ignore lint: caracteres de controle são exatamente o alvo
const CONTROLES = /[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

export function normalizarTexto(s: string): string {
  return s.normalize("NFC").replace(INVISIVEIS, "").replace(CONTROLES, "").replace(/[\u00A0\u2007\u202F\u2009\u200A]/g, " ").replace(/\s+/g, " ").trim();
}

function estilo(trechos: Trecho[]) {
  let negrito = 0, italico = 0, titulo = 0, total = 0;
  for (const t of trechos) {
    const n = t.texto.replace(/\s/g, "").length;
    if (n === 0) continue;
    const f = nomeFonte(t.fonte);
    total += n;
    if (NEGRITO.test(f)) negrito += n;
    if (ITALICO.test(f)) italico += n;
    if (TITULO.test(f)) titulo += n;
  }
  const maioria = (v: number) => total > 0 && v * 2 > total;
  return { negrito: maioria(negrito), italico: maioria(italico), titulo: maioria(titulo) };
}

function textoDaLinha(ordenados: Trecho[]): string {
  let s = "";
  let fim = -Infinity;
  for (const t of ordenados) {
    if (s !== "" && t.x - fim > 0.15 * Math.max(t.h, 1) && !s.endsWith(" ") && !t.texto.startsWith(" ")) s += " ";
    s += t.texto;
    fim = t.x + t.w;
  }
  return s;
}

/**
 * Monta as linhas de uma página. `divisorX` separa duas colunas (esquerda < divisorX ≤ direita); null = coluna única.
 * A ordem devolvida é de leitura: coluna da esquerda de cima para baixo, depois a da direita.
 */
export function linhasDaPagina(pagina: PaginaPdf, divisorX: number | null, lacuna = Infinity): Linha[] {
  const saida: Linha[] = [];
  for (const coluna of [0, 1] as const) {
    const doGrupo = pagina.trechos
      .filter((t) => t.texto.trim() !== "" && (divisorX === null ? coluna === 0 : coluna === 0 ? t.x < divisorX : t.x >= divisorX))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    let atual: Trecho[] = [];
    let yAtual = 0;
    const fechar = () => {
      if (atual.length === 0) return;
      const ordenados = [...atual].sort((a, b) => a.x - b.x);
      atual = [];
      // Um vão grande na mesma altura separa blocos diferentes (legenda ao lado de texto, células de tabela).
      const segmentos: Trecho[][] = [[]];
      let fim = -Infinity;
      for (const t of ordenados) {
        if (segmentos[segmentos.length - 1]!.length > 0 && t.x - fim > lacuna) segmentos.push([]);
        segmentos[segmentos.length - 1]!.push(t);
        fim = t.x + t.w;
      }
      for (const seg of segmentos) {
        const bruto = textoDaLinha(seg);
        const marcador = MARCADORES.test(bruto.trimStart());
        const texto = normalizarTexto(bruto.replace(MARCADORES, ""));
        if (texto === "") continue;
        saida.push({
          pagina: pagina.numero, coluna, x: seg[0]!.x, x1: Math.max(...seg.map((t) => t.x + t.w)),
          y: yAtual, h: Math.max(...seg.map((t) => t.h)), texto, ...estilo(seg), marcador,
        });
      }
    };
    for (const t of doGrupo) {
      if (atual.length > 0 && Math.abs(t.y - yAtual) > Math.max(1.5, 0.4 * Math.min(t.h, atual[0]!.h))) fechar();
      if (atual.length === 0) yAtual = t.y;
      atual.push(t);
    }
    fechar();
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Emenda de linhas e conserto de hífen de fim de linha
// ---------------------------------------------------------------------------
// Prefixos que levam hífen de verdade ("ex-", "vice-"...) e finais de palavra composta ("mato-grossense"):
// nesses casos o hífen fica e o trecho é sinalizado para conferência.
const PREFIXOS = new Set(["ex", "vice", "pré", "pós", "pró", "sub", "anti", "semi", "sócio", "ultra", "super", "inter", "intra", "extra", "pan", "recém", "além", "aquém", "sem", "não", "meia", "pseudo", "neo"]);
const FINAIS_COMPOSTOS = /^(grossense|americano|americana|brasileir|europeu|europeia|asiátic|africano|africana|latino|sul\b|norte\b|leste\b|oeste\b|sudeste|nordeste|mirim|açu|guaçu)/i;

// Letras coladas no fim do texto (varredura de trás para frente: linear).
function ultimaPalavra(s: string): string {
  let i = s.length;
  while (i > 0 && /\p{L}/u.test(s[i - 1]!)) i--;
  return s.slice(i);
}

export type Emenda = { texto: string; duvidas: string[] };

/** Junta linhas de um mesmo parágrafo. "cres-" + "ce" vira "cresce"; casos ambíguos mantêm o hífen e vão em `duvidas`. */
export function emendarLinhas(linhas: string[]): Emenda {
  const duvidas: string[] = [];
  let acc = "";
  for (const bruta of linhas) {
    const l = bruta.trim();
    if (l === "") continue;
    if (acc === "") { acc = l; continue; }
    // só é hífen de quebra se vier colado em uma letra (não " - ", nem " – ")
    const esq = acc.endsWith("-") ? ultimaPalavra(acc.slice(0, -1)) : "";
    if (esq !== "" && /^[\p{L}\p{N}]/u.test(l)) {
      const dir = /^[\p{L}\p{N}]+/u.exec(l)![0];
      const maiusculaDepois = /^\p{Lu}/u.test(l);
      const base = acc.slice(0, -1);
      if (maiusculaDepois) {
        const sigla = esq === esq.toUpperCase();
        if (sigla && esq.length >= 4) acc = acc + l; // sigla inteira + UF/órgão: DETRAN-DF (hífen de verdade)
        else if (sigla && /^\p{Lu}{3,}$/u.test(dir)) acc = base + l; // sigla partida: DE-TRAN-MT → DETRAN-MT
        else { acc = acc + l; duvidas.push(`${esq}-${dir}`); }
      } else if (/^feiras?\b/iu.test(dir)) {
        acc = acc + l; // segunda-feira, quarta-feira: o hífen é sempre de verdade
      } else if (PREFIXOS.has(esq.toLowerCase()) || FINAIS_COMPOSTOS.test(dir)) {
        acc = acc + l;
        duvidas.push(`${esq}-${dir}`);
      } else {
        acc = base + l;
      }
    } else {
      acc = `${acc} ${l}`;
    }
  }
  return { texto: acc.replace(/\s+/g, " ").trim(), duvidas };
}

/** Coluna divisória de uma página de duas colunas: o vão mais largo perto do meio. null se o texto não se divide. */
export function divisorDeColunas(pagina: PaginaPdf): number | null {
  const meio = pagina.largura / 2;
  const trechos = pagina.trechos.filter((t) => t.texto.trim() !== "" && t.w > 0);
  if (trechos.length < 10) return null;
  const faixa = trechos.filter((t) => t.x < meio + 40 && t.x + t.w > meio - 40 && t.h < 20);
  // Nenhum texto "normal" atravessa o meio da página: é duas colunas.
  const atravessam = faixa.filter((t) => t.x < meio - 10 && t.x + t.w > meio + 10);
  return atravessam.length === 0 ? meio : null;
}
