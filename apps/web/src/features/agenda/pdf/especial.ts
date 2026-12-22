// Leitor da Agenda Especial: parágrafos, títulos (negrito), listas (marcador), tabelas (linhas desenhadas) e nada de imagens.
// O título da edição não vem do PDF (a faixa é imagem): quem digita é o editor. Legendas de imagem (itálico pequeno) são ignoradas.
import { blocoVazio, estadoVazio, type BlocoEd, type EstadoEditor } from "../rascunho.ts";
import { LIMITE_BLOCOS } from "../tipos.ts";
import { agruparParagrafos } from "./diaria.ts";
import { emendarLinhas, linhasDaPagina, type Linha } from "./linhas.ts";
import type { Alerta, PaginaPdf, Segmento } from "./modelo.ts";
import { cortar, dataBr, dataDoNomeDeArquivo, isoDeDataBr, resumoVazio, type LeituraPdf } from "./resultado.ts";

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/\s+/g, " ").trim();
const BANNER = new Set(["AGENDA", "DIARIA", "ESPECIAL", "AGENDA DIARIA", "AGENDA ESPECIAL"]);

// ---------------------------------------------------------------------------
// Tabelas: grade formada pelas linhas desenhadas (segmentos finos) da página.
// ---------------------------------------------------------------------------
type Grade = { xs: number[]; ys: number[] }; // limites de colunas (crescente) e de linhas (decrescente: de cima para baixo)

const juntaProximos = (valores: number[], tol: number): number[] => {
  const ord = [...valores].sort((a, b) => a - b);
  const grupos: number[][] = [];
  for (const v of ord) {
    const g = grupos[grupos.length - 1];
    if (g && v - g[g.length - 1]! <= tol) g.push(v);
    else grupos.push([v]);
  }
  return grupos.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
};

function agruparSegmentos(segs: Segmento[]): Segmento[][] {
  const pai = segs.map((_, i) => i);
  const raiz = (i: number): number => (pai[i] === i ? i : (pai[i] = raiz(pai[i]!)));
  const toca = (a: Segmento, b: Segmento) => a.x0 <= b.x1 + 2 && b.x0 <= a.x1 + 2 && a.y0 <= b.y1 + 2 && b.y0 <= a.y1 + 2;
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (toca(segs[i]!, segs[j]!)) pai[raiz(i)] = raiz(j);
  const mapa = new Map<number, Segmento[]>();
  segs.forEach((s, i) => (mapa.get(raiz(i)) ?? mapa.set(raiz(i), []).get(raiz(i))!).push(s));
  return [...mapa.values()];
}

export function detectarGrades(p: PaginaPdf): Grade[] {
  const grades: Grade[] = [];
  const candidatos = p.segmentos.filter((s) => (s.x1 - s.x0 <= 1.5 && s.y1 - s.y0 >= 10) || (s.y1 - s.y0 <= 1.5 && s.x1 - s.x0 >= 40));
  if (candidatos.length > 600) return [];
  for (const grupo of agruparSegmentos(candidatos)) {
    const verticais = grupo.filter((s) => s.x1 - s.x0 <= 1.5);
    const horizontais = grupo.filter((s) => s.y1 - s.y0 <= 1.5);
    const xs = juntaProximos(verticais.map((s) => (s.x0 + s.x1) / 2), 2.5);
    let ys = juntaProximos(horizontais.map((s) => (s.y0 + s.y1) / 2), 2.5);
    if (xs.length < 3 || xs.length > 5 || ys.length < 3) continue;
    // linhas de borda dupla ficam coladas (menos de 6 pt): vira uma só
    ys = juntaProximos(ys, 5.9);
    if (ys.length < 3) continue;
    grades.push({ xs, ys: ys.sort((a, b) => b - a) });
  }
  return grades;
}

const dentro = (g: Grade, l: Linha) => l.x >= g.xs[0]! - 2 && l.x <= g.xs[g.xs.length - 1]! && l.y > g.ys[g.ys.length - 1]! - 1 && l.y < g.ys[0]! + 1;

type Tabela = { colunas: string[]; linhas: string[][]; cabecalho: boolean };

function lerGrade(g: Grade, linhas: Linha[], duvidas: Set<string>, alertas: Alerta[]): Tabela | null {
  const ncol = g.xs.length - 1;
  const nlin = g.ys.length - 1;
  const celulas: Linha[][][] = Array.from({ length: nlin }, () => Array.from({ length: ncol }, () => [] as Linha[]));
  for (const l of linhas) {
    let c = -1, r = -1;
    for (let i = 0; i < ncol; i++) if (l.x >= g.xs[i]! - 2 && l.x < g.xs[i + 1]! - 2) c = i;
    for (let j = 0; j < nlin; j++) if (l.y < g.ys[j]! + 1 && l.y > g.ys[j + 1]! - 1) { r = j; break; }
    if (c >= 0 && r >= 0) celulas[r]![c]!.push(l);
  }
  const texto = (ls: Linha[]): string => {
    if (ls.length === 0) return "";
    const ordenadas = [...ls].sort((a, b) => b.y - a.y);
    const minX = Math.min(...ordenadas.map((l) => l.x));
    const partes = agruparParagrafos(ordenadas, { curtaFechada: false }).map((par) => {
      const e = emendarLinhas(par.map((l) => l.texto));
      e.duvidas.forEach((d) => duvidas.add(d));
      return (par[0]!.x > minX + 3 || par[0]!.marcador ? "• " : "") + e.texto;
    });
    return cortar(partes.join("\n"), 800, alertas, "Uma célula da tabela");
  };
  const matriz = celulas.map((linha) => linha.map(texto));
  const uteis: string[][] = matriz.filter((l) => l.some((c) => c !== ""));
  if (uteis.length === 0) return null;
  const primeira = celulas[matriz.indexOf(uteis[0]!)]!;
  const cabecalho = primeira.every((c) => c.length === 0 || c.every((l) => l.negrito)) && uteis[0]!.every((c) => c !== "");
  return cabecalho
    ? { colunas: uteis[0]!.map((c) => c.replace(/\n/g, " ").slice(0, 80)), linhas: uteis.slice(1), cabecalho: true }
    : { colunas: Array.from({ length: ncol }, (_, i) => `Coluna ${i + 1}`), linhas: uteis, cabecalho: false };
}

// ---------------------------------------------------------------------------
// Leitor
// ---------------------------------------------------------------------------
type Peca =
  | { tipo: "titulo"; texto: string; nivel: 2 | 3 }
  | { tipo: "paragrafo"; texto: string; marcador: boolean; recuo: number; fim: string; inicioMinuscula: boolean }
  | { tipo: "tabela"; tabela: Tabela };

const mediana = (v: number[]) => (v.length === 0 ? 0 : [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!);

export function lerEspecial(paginas: PaginaPdf[], contexto: { dataEscolhida: string; nomeArquivo?: string; titulo?: string }): LeituraPdf {
  const alertas: Alerta[] = [];
  const resumo = resumoVazio(paginas.length);
  const estado: EstadoEditor = estadoVazio(contexto.dataEscolhida, contexto.titulo?.trim() ?? "");
  const duvidas = new Set<string>();
  let dataPdf: string | null = null;
  let legendas = 0;
  const pecas: Peca[] = [];

  // Altura típica do corpo (para reconhecer legendas pequenas em itálico).
  const todasPorPagina = paginas.map((p) => linhasDaPagina(p, null, 14));
  const alturaCorpo = mediana(todasPorPagina.flat().filter((l) => !l.negrito && !l.italico && !l.titulo && l.texto.length > 30).map((l) => l.h));

  paginas.forEach((p, idx) => {
    const todas = todasPorPagina[idx]!;
    const grades = detectarGrades(p);
    const naGrade = new Set<Linha>();
    const tabelasDaPagina: Array<{ topo: number; tabela: Tabela }> = [];
    for (const g of grades) {
      const doGrupo = todas.filter((l) => dentro(g, l));
      doGrupo.forEach((l) => naGrade.add(l));
      const t = lerGrade(g, doGrupo, duvidas, alertas);
      if (t) tabelasDaPagina.push({ topo: g.ys[0]!, tabela: t });
    }

    const corpo: Linha[] = [];
    for (const l of todas) {
      if (naGrade.has(l)) continue;
      if (l.titulo) {
        const d = /(\d{2})\/(\d{2})\/(\d{4})/.exec(l.texto);
        if (d) dataPdf ??= isoDeDataBr(d[1]!, d[2]!, d[3]!);
        continue;
      }
      if (BANNER.has(semAcento(l.texto))) continue;
      if (l.italico && alturaCorpo > 0 && l.h < alturaCorpo * 0.8) { legendas++; continue; }
      corpo.push(l);
    }
    corpo.sort((a, b) => b.y - a.y || a.x - b.x);

    // Em ordem de leitura: blocos de texto e tabelas intercalados pela altura.
    type Fatia = { topo: number; linhas?: Linha[]; tabela?: Tabela };
    const fatias: Fatia[] = [];
    let atual: Linha[] = [];
    const ordemTabelas = [...tabelasDaPagina].sort((a, b) => b.topo - a.topo);
    let t = 0;
    for (const l of corpo) {
      while (t < ordemTabelas.length && ordemTabelas[t]!.topo > l.y) {
        if (atual.length > 0) { fatias.push({ topo: atual[0]!.y, linhas: atual }); atual = []; }
        fatias.push({ topo: ordemTabelas[t]!.topo, tabela: ordemTabelas[t]!.tabela });
        t++;
      }
      atual.push(l);
    }
    if (atual.length > 0) fatias.push({ topo: atual[0]!.y, linhas: atual });
    for (; t < ordemTabelas.length; t++) fatias.push({ topo: ordemTabelas[t]!.topo, tabela: ordemTabelas[t]!.tabela });

    for (const f of fatias) {
      if (f.tabela) { pecas.push({ tipo: "tabela", tabela: f.tabela }); continue; }
      // Títulos: linhas inteiras em negrito (seguidas viram um título só). Numerado "1." = nível 3; os demais, nível 2.
      const linhas = f.linhas!;
      const passo = Math.min(mediana(linhas.slice(1).map((l, i) => linhas[i]!.y - l.y).filter((d) => d > 0 && d < 40)) || 18, 1.6 * Math.max(...linhas.map((l) => l.h)));
      let bloco: Linha[] = [];
      const fechaTexto = () => {
        if (bloco.length === 0) return;
        for (const par of agruparParagrafos(bloco, { curtaFechada: false })) {
          const e = emendarLinhas(par.map((l) => l.texto));
          e.duvidas.forEach((d) => duvidas.add(d));
          pecas.push({ tipo: "paragrafo", texto: e.texto, marcador: par[0]!.marcador, recuo: par[0]!.x, fim: e.texto.slice(-1), inicioMinuscula: /^\p{Ll}/u.test(e.texto) });
        }
        bloco = [];
      };
      for (let i = 0; i < linhas.length; ) {
        const l = linhas[i]!;
        if (l.negrito) {
          fechaTexto();
          const partes = [l];
          while (i + partes.length < linhas.length && linhas[i + partes.length]!.negrito && linhas[i + partes.length - 1]!.y - linhas[i + partes.length]!.y < Math.max(passo, l.h) * 1.4) partes.push(linhas[i + partes.length]!);
          const e = emendarLinhas(partes.map((x) => x.texto));
          e.duvidas.forEach((d) => duvidas.add(d));
          pecas.push({ tipo: "titulo", texto: e.texto, nivel: /^\d+\s*[.)]\s/.test(e.texto) ? 3 : 2 });
          i += partes.length;
        } else {
          bloco.push(l);
          i++;
        }
      }
      fechaTexto();
    }
  });

  // Parágrafo cortado pela quebra de página (anterior sem ponto final e próximo começando em minúscula) volta a ser um só.
  const unidas: Peca[] = [];
  for (const pc of pecas) {
    const ant = unidas[unidas.length - 1];
    if (pc.tipo === "paragrafo" && ant?.tipo === "paragrafo" && pc.inicioMinuscula && !/[.:;!?]$/u.test(ant.texto) && !pc.marcador) {
      const e = emendarLinhas([ant.texto, pc.texto]);
      e.duvidas.forEach((d) => duvidas.add(d));
      ant.texto = e.texto;
      ant.fim = e.texto.slice(-1);
    } else if (pc.tipo === "tabela" && ant?.tipo === "tabela" && ant.tabela.colunas.length === pc.tabela.colunas.length && (!pc.tabela.cabecalho || pc.tabela.colunas.every((c, i) => c === ant.tabela.colunas[i]))) {
      ant.tabela.linhas.push(...pc.tabela.linhas); // tabela que continua na página seguinte (cabeçalho repetido)
    } else {
      unidas.push(pc);
    }
  }

  // Peças → blocos do editor (listas: parágrafos consecutivos que começam com marcador).
  const corpoBlocos: BlocoEd[] = [];
  for (let i = 0; i < unidas.length; i++) {
    const pc = unidas[i]!;
    if (pc.tipo === "titulo") {
      const b = blocoVazio("titulo");
      b.texto = cortar(pc.texto, 160, alertas, "Um título");
      b.nivel = pc.nivel;
      corpoBlocos.push(b);
    } else if (pc.tipo === "tabela") {
      const b = blocoVazio("tabela");
      b.colunas = pc.tabela.colunas.slice(0, 4);
      b.linhas = pc.tabela.linhas.slice(0, 40).map((l) => l.slice(0, b.colunas.length));
      if (pc.tabela.linhas.length > 40) alertas.push({ nivel: "atencao", texto: "Uma tabela do PDF tem mais de 40 linhas; as demais ficaram de fora." });
      if (pc.tabela.colunas.length > 4) alertas.push({ nivel: "atencao", texto: "Uma tabela do PDF tem mais de 4 colunas; as demais ficaram de fora." });
      if (!pc.tabela.cabecalho) alertas.push({ nivel: "info", texto: "Uma tabela do PDF não tem cabeçalho reconhecido: dei nomes genéricos às colunas." });
      corpoBlocos.push(b);
    } else if (pc.marcador) {
      const itens = [pc.texto];
      while (i + 1 < unidas.length && unidas[i + 1]!.tipo === "paragrafo" && (unidas[i + 1] as Extract<Peca, { tipo: "paragrafo" }>).marcador && itens.length < 30) {
        itens.push((unidas[++i] as Extract<Peca, { tipo: "paragrafo" }>).texto);
      }
      const b = blocoVazio("lista");
      b.itensTexto = itens.map((t) => cortar(t, 600, alertas, "Um item de lista")).join("\n");
      corpoBlocos.push(b);
    } else {
      const b = blocoVazio("paragrafo");
      b.texto = cortar(pc.texto, 4000, alertas, "Um parágrafo");
      corpoBlocos.push(b);
    }
  }
  if (corpoBlocos.length > LIMITE_BLOCOS) {
    alertas.push({ nivel: "atencao", texto: `O PDF gerou mais de ${LIMITE_BLOCOS} blocos: os ${corpoBlocos.length - LIMITE_BLOCOS} últimos ficaram de fora.` });
    corpoBlocos.length = LIMITE_BLOCOS;
  }
  estado.corpo = corpoBlocos;

  resumo.blocos = corpoBlocos.length;
  resumo.paragrafos = corpoBlocos.filter((b) => b.tipo === "paragrafo").length;
  resumo.imagensIgnoradas = paginas.reduce((n, p) => n + p.imagens, 0);
  if (corpoBlocos.length === 0) alertas.push({ nivel: "atencao", texto: "Não encontrei texto no PDF da Especial." });
  if (resumo.imagensIgnoradas > 0) alertas.push({ nivel: "info", texto: `${resumo.imagensIgnoradas} ${resumo.imagensIgnoradas === 1 ? "imagem" : "imagens"} do PDF não ${resumo.imagensIgnoradas === 1 ? "é lida" : "são lidas"} (fotos entram em outra etapa).` });
  if (legendas > 0) alertas.push({ nivel: "info", texto: `${legendas} legenda${legendas === 1 ? "" : "s"} de imagem ${legendas === 1 ? "foi ignorada" : "foram ignoradas"}.` });
  if (estado.titulo === "") alertas.push({ nivel: "atencao", texto: "O título da Especial não vem do PDF (a faixa é uma imagem): digite o título." });
  const dataArquivo = contexto.nomeArquivo ? dataDoNomeDeArquivo(contexto.nomeArquivo) : null;
  if (!dataPdf) alertas.push({ nivel: "info", texto: "Não encontrei a data dentro do PDF. Confira se a data da edição está certa." });
  else if (dataPdf !== contexto.dataEscolhida) alertas.push({ nivel: "atencao", texto: `A data dentro do PDF é ${dataBr(dataPdf)}, mas a edição está em ${dataBr(contexto.dataEscolhida)}. Confira.` });
  if (dataArquivo && dataArquivo !== contexto.dataEscolhida && dataArquivo !== dataPdf) alertas.push({ nivel: "atencao", texto: `O nome do arquivo indica ${dataBr(dataArquivo)}, diferente da data da edição (${dataBr(contexto.dataEscolhida)}).` });
  if (duvidas.size > 0) alertas.push({ nivel: "atencao", texto: `Hífen de quebra de linha incerto em: ${[...duvidas].slice(0, 12).map((d) => `«${d}»`).join(", ")}. Confira se o hífen existe na palavra.` });
  return { estado, alertas, resumo, dataPdf };
}
