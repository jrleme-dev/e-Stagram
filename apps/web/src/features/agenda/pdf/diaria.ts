// Leitor da Agenda Diária: transforma as páginas extraídas em um rascunho (EstadoEditor) + alertas de conferência.
// Regras (nunca pelo tamanho da fonte): colunas pela posição; seção pela fonte de título; notícia = título em negrito
// seguido do resumo em itálico; fonte = depois do último " – "/" - " do título; destaque = fundo escuro; link = anotação
// Link sobre a notícia, aceito só se for do Núcleo. Texto desconhecido vira "outros" ou alerta, nunca erro.
import { legendaIndicador } from "./fotos.ts";
import { estadoVazio, itemVazio, novaChave, quizVazio, type EstadoEditor, type ItemEd } from "../rascunho.ts";
import { LIMITE_ALTERNATIVAS, LIMITE_ITENS, linkValido, type SecaoItem } from "../tipos.ts";
import { emendarLinhas, linhasDaPagina, type Linha } from "./linhas.ts";
import type { Alerta, PaginaPdf, Retangulo } from "./modelo.ts";
import { cortar, dataBr, dataDoNomeDeArquivo, isoDeDataBr, resumoVazio, type LeituraPdf } from "./resultado.ts";

type Secao = "hoje" | "clipping" | "saude" | "quiz" | "outros";

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/\s+/g, " ").trim();
const SECOES: Record<string, Secao> = { "HOJE": "hoje", "CLIPPING DO DIA": "clipping", "SAUDE E BEM-ESTAR": "saude", "SAUDE E BEM ESTAR": "saude", "QUIZ DIARIO": "quiz" };
const BANNER = new Set(["AGENDA", "DIARIA", "ESPECIAL", "AGENDA DIARIA", "AGENDA ESPECIAL"]);

const ehEscuro = (cor: string): boolean => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(cor);
  if (!m) return false;
  const [r, g, b] = [m[1]!, m[2]!, m[3]!].map((h) => parseInt(h, 16));
  return (r! + g! + b!) / 3 / 255 < 0.15;
};

/** Fundo escuro atrás de um título de notícia: bloco largo e alto o bastante (fora filetes e a tarja do rodapé). */
function fundoEscuro(retangulos: Retangulo[], l: Linha): boolean {
  return retangulos.some((r) => ehEscuro(r.cor) && r.x1 - r.x0 >= 150 && r.y1 - r.y0 >= 18 && r.x0 <= l.x + 6 && r.x1 >= l.x1 - 6 && r.y0 <= l.y + 1 && r.y1 >= l.y + l.h * 0.6);
}

type Rascunho = { titulo: Linha[]; resumo: Linha[]; secao: SecaoItem; destaque: boolean };

export function lerDiaria(paginas: PaginaPdf[], contexto: { dataEscolhida: string; nomeArquivo?: string; titulo?: string }): LeituraPdf {
  const alertas: Alerta[] = [];
  const resumo = resumoVazio(paginas.length);
  const estado: EstadoEditor = estadoVazio(contexto.dataEscolhida, contexto.titulo?.trim() || "Agenda Diária");

  // 1) Fluxo de leitura: página a página, coluna da esquerda e depois a da direita; cada linha herda a última seção vista.
  const porSecao: Record<Secao, Linha[]> = { hoje: [], clipping: [], saude: [], quiz: [], outros: [] };
  const todas: Linha[] = [];
  let secao: Secao | null = null;
  let dataPdf: string | null = null;
  const ignoradas: string[] = [];
  const desconhecidas: string[] = [];
  for (const p of paginas) {
    for (const l of linhasDaPagina(p, p.largura / 2)) {
      if (l.titulo) {
        const d = /(\d{2})\/(\d{2})\/(\d{4})/.exec(l.texto);
        if (d) { dataPdf ??= isoDeDataBr(d[1]!, d[2]!, d[3]!); continue; }
        const chave = semAcento(l.texto);
        if (BANNER.has(chave)) continue;
        const conhecida = SECOES[chave];
        if (conhecida) { secao = conhecida; continue; }
        if (/^[\p{Lu}\p{N}\s&.,/-]{4,40}$/u.test(l.texto)) { secao = "outros"; desconhecidas.push(l.texto); continue; }
        ignoradas.push(l.texto);
        continue;
      }
      todas.push(l);
      if (secao) porSecao[secao].push(l);
      else ignoradas.push(l.texto);
    }
  }
  if (desconhecidas.length > 0) alertas.push({ nivel: "atencao", texto: `Seção nova no PDF (${[...new Set(desconhecidas)].map((s) => `«${s}»`).join(", ")}): as notícias foram para "Outros assuntos". Confira.` });
  if (ignoradas.length > 0) alertas.push({ nivel: "info", texto: `${ignoradas.length} linha${ignoradas.length === 1 ? "" : "s"} fora de qualquer seção ${ignoradas.length === 1 ? "foi ignorada" : "foram ignoradas"}.` });
  const duvidas = new Set<string>();

  // 2) Data: o PDF manda no alerta; quem decide é a data escolhida no formulário.
  const dataArquivo = contexto.nomeArquivo ? dataDoNomeDeArquivo(contexto.nomeArquivo) : null;
  if (!dataPdf) alertas.push({ nivel: "atencao", texto: "Não encontrei a data dentro do PDF. Confira se a data da edição está certa." });
  else if (dataPdf !== contexto.dataEscolhida) alertas.push({ nivel: "atencao", texto: `A data dentro do PDF é ${dataBr(dataPdf)}, mas a edição está em ${dataBr(contexto.dataEscolhida)}. Confira.` });
  if (dataArquivo && dataArquivo !== contexto.dataEscolhida && dataArquivo !== dataPdf) alertas.push({ nivel: "atencao", texto: `O nome do arquivo indica ${dataBr(dataArquivo)}, diferente da data da edição (${dataBr(contexto.dataEscolhida)}).` });

  // 3) Hoje: parágrafos (começam em linha recuada ou depois de linha curta fechada com pontuação). Legendas em itálico são das imagens.
  const hoje = porSecao.hoje;
  const legendasTodas = hoje.filter((l) => l.italico).map((l) => l.texto.replace(/[.\s]+$/, ""));
  const legendas = legendasTodas.filter(legendaIndicador);
  const corpoHoje = hoje.filter((l) => !l.italico && !l.negrito);
  const paragrafosHoje = agruparParagrafos(corpoHoje);
  const textos: string[] = [];
  for (const par of paragrafosHoje) {
    const e = emendarLinhas(par.map((l) => l.texto));
    e.duvidas.forEach((d) => duvidas.add(d));
    textos.push(cortar(e.texto, 4000, alertas, "Um parágrafo de Hoje"));
  }
  estado.hojeTexto = textos.join("\n\n");
  resumo.paragrafos = textos.length;
  if (textos.length === 0) alertas.push({ nivel: "atencao", texto: "Não encontrei o texto da seção Hoje." });
  if (legendas.length > 0) {
    alertas.push({ nivel: "atencao", texto: `A seção Hoje tem ${legendas.length === 1 ? "um número em destaque" : "números em destaque"} dentro de imagem (${legendas.map((l) => `«${l}»`).join(", ")}). Preencha em Indicadores o valor que aparece na imagem.` });
  }

  // 4) Notícias: título em negrito, resumo em itálico; um título em negrito depois de resumo abre outra notícia.
  const retangulos = new Map(paginas.map((p) => [p.numero, p.retangulos]));
  const rascunhos: Rascunho[] = [];
  let orfas = 0;
  for (const nome of ["clipping", "saude", "outros"] as const) {
    let atual: Rascunho | null = null;
    for (const l of porSecao[nome]) {
      if (l.negrito) {
        if (!atual || atual.resumo.length > 0) {
          atual = { titulo: [], resumo: [], secao: nome, destaque: false };
          rascunhos.push(atual);
        }
        atual.titulo.push(l);
      } else if (atual) {
        atual.resumo.push(l);
      } else {
        orfas++;
      }
    }
  }
  if (orfas > 0) alertas.push({ nivel: "atencao", texto: `${orfas} linha${orfas === 1 ? "" : "s"} de texto sem título de notícia ${orfas === 1 ? "foi ignorada" : "foram ignoradas"}.` });

  const itens: ItemEd[] = [];
  const linhaParaItem = new Map<Linha, number>();
  let semFonte = 0, truncadas = 0;
  for (const r of rascunhos) {
    if (itens.length >= LIMITE_ITENS) { truncadas++; continue; }
    const tit = emendarLinhas(r.titulo.map((l) => l.texto));
    const res = emendarLinhas(r.resumo.map((l) => l.texto));
    [...tit.duvidas, ...res.duvidas].forEach((d) => duvidas.add(d));
    let titulo = tit.texto;
    let fonte = "";
    const corte = Math.max(titulo.lastIndexOf(" – "), titulo.lastIndexOf(" — "), titulo.lastIndexOf(" - "));
    if (corte > 0) {
      const depois = titulo.slice(corte + 3).trim();
      if (depois.length >= 2 && depois.length <= 80) { fonte = depois; titulo = titulo.slice(0, corte).trim(); }
    }
    if (fonte === "") semFonte++;
    const it = itemVazio(r.secao);
    it.titulo = cortar(titulo, 300, alertas, "Um título de notícia");
    it.fonte = cortar(fonte, 120, alertas, "Uma fonte");
    it.resumo = cortar(res.texto, 1500, alertas, "Um resumo de notícia");
    it.destaque = fundoEscuro(retangulos.get(r.titulo[0]!.pagina) ?? [], r.titulo[0]!);
    for (const l of [...r.titulo, ...r.resumo]) linhaParaItem.set(l, itens.length);
    itens.push(it);
  }
  if (truncadas > 0) alertas.push({ nivel: "atencao", texto: `O PDF tem mais de ${LIMITE_ITENS} notícias: ${truncadas} ficaram de fora.` });
  if (semFonte > 0) alertas.push({ nivel: "info", texto: `${semFonte} notícia${semFonte === 1 ? "" : "s"} sem fonte reconhecida (o título não termina em "– Portal …"). Preencha a fonte, se houver.` });

  // 5) Links: a anotação cobre as linhas da notícia; vale o primeiro (pelo título) que for do Núcleo.
  const doNucleo = new Map<number, Set<string>>();
  let foraDoNucleo = 0;
  for (const p of paginas) {
    const linhas = [...linhaParaItem.keys()].filter((l) => l.pagina === p.numero);
    for (const k of p.links) {
      const cx = (k.x0 + k.x1) / 2, cy = (k.y0 + k.y1) / 2;
      let melhor: Linha | null = null, dist = Infinity;
      for (const l of linhas) {
        if (cx < l.x - 3 || cx > l.x1 + 3) continue;
        const d = Math.abs(cy - (l.y + l.h * 0.3));
        if (d < dist && d <= Math.max(l.h, 8)) { melhor = l; dist = d; }
      }
      if (!melhor) continue;
      const v = linkValido(k.url);
      if (!v) { foraDoNucleo++; continue; }
      const idx = linhaParaItem.get(melhor)!;
      (doNucleo.get(idx) ?? doNucleo.set(idx, new Set()).get(idx)!).add(v);
    }
  }
  let multiplos = 0;
  itens.forEach((it, i) => {
    const s = doNucleo.get(i);
    if (!s || s.size === 0) return;
    if (s.size > 1) multiplos++;
    it.link = [...s][0]!;
  });
  if (multiplos > 0) alertas.push({ nivel: "atencao", texto: `${multiplos} notícia${multiplos === 1 ? "" : "s"} com mais de um link do Núcleo no PDF: usei o primeiro. Confira.` });
  if (foraDoNucleo > 0) alertas.push({ nivel: "info", texto: `${foraDoNucleo} link${foraDoNucleo === 1 ? "" : "s"} do PDF não é do Núcleo e foi ignorado.` });
  const semLink = itens.filter((i) => i.secao === "clipping" && i.link === "").length;
  if (semLink > 0) alertas.push({ nivel: "atencao", texto: `${semLink} notícia${semLink === 1 ? "" : "s"} do Clipping sem link do Núcleo.` });
  estado.itens = itens;
  resumo.noticias = itens.filter((i) => i.secao === "clipping").length;
  resumo.saude = itens.filter((i) => i.secao === "saude").length;
  resumo.outros = itens.filter((i) => i.secao === "outros").length;
  resumo.destaques = itens.filter((i) => i.destaque).length;
  resumo.links = itens.filter((i) => i.link !== "").length;
  if (itens.length === 0) alertas.push({ nivel: "atencao", texto: "Não encontrei nenhuma notícia no PDF." });

  // 6) Quiz: pergunta, alternativas "A) …" e gabarito em "Resposta: Opção X." (geralmente na última página).
  const linhasQuiz = porSecao.quiz.map((l) => l.texto);
  let gabarito: number | null = null;
  const corpoQuiz: string[] = [];
  for (const t of linhasQuiz) {
    const g = /^Resposta\s*:\s*Op[çc][ãa]o\s*([A-F])\b/iu.exec(t);
    if (g) gabarito ??= g[1]!.toUpperCase().charCodeAt(0) - 65;
    else corpoQuiz.push(t);
  }
  const alternativas: string[][] = [];
  const pergunta: string[] = [];
  for (const t of corpoQuiz) {
    const a = /^([A-F])\s*\)\s*(.*)$/u.exec(t);
    if (a && a[1]!.charCodeAt(0) - 65 === alternativas.length) alternativas.push([a[2]!]);
    else if (alternativas.length > 0) alternativas[alternativas.length - 1]!.push(t);
    else pergunta.push(t);
  }
  if (pergunta.length > 0 || alternativas.length > 0) {
    const q = quizVazio();
    const pe = emendarLinhas(pergunta);
    pe.duvidas.forEach((d) => duvidas.add(d));
    q.pergunta = cortar(pe.texto, 500, alertas, "A pergunta do quiz");
    q.alternativas = alternativas.slice(0, LIMITE_ALTERNATIVAS).map((ls) => {
      const e = emendarLinhas(ls);
      e.duvidas.forEach((d) => duvidas.add(d));
      return cortar(e.texto.replace(/\s*[;.]+$/u, ""), 300, alertas, "Uma alternativa do quiz");
    });
    if (q.alternativas.length < 2) alertas.push({ nivel: "atencao", texto: "Não consegui separar as alternativas do quiz (A, B, C…). Preencha-as na conferência." });
    while (q.alternativas.length < 2) q.alternativas.push("");
    if (gabarito !== null && gabarito < q.alternativas.length) { q.correta = gabarito; resumo.gabarito = true; }
    else alertas.push({ nivel: "atencao", texto: gabarito === null ? "Não encontrei o gabarito do quiz («Resposta: Opção X»). Marque a alternativa correta." : "O gabarito do PDF não corresponde a nenhuma alternativa. Marque a alternativa correta." });
    estado.quiz = q;
    resumo.quiz = true;
  } else {
    alertas.push({ nivel: "info", texto: "Não encontrei o quiz no PDF." });
  }

  if (duvidas.size > 0) alertas.push({ nivel: "atencao", texto: `Hífen de quebra de linha incerto em: ${[...duvidas].slice(0, 12).map((d) => `«${d}»`).join(", ")}. Confira se o hífen existe na palavra.` });
  const fotos = paginas.flatMap((p) => p.fotos ?? []).slice(0, 8);
  resumo.imagensIgnoradas = Math.max(0, paginas.reduce((n, p) => n + p.imagens, 0) - fotos.length);
  const sugestoes = legendasTodas.filter((t) => !legendaIndicador(t));
  if (sugestoes.length) alertas.push({ nivel: "info", texto: "Legendas para conferir: " + sugestoes.slice(0, 8).map((t) => t.slice(0, 120)).join(" · ") });
  if (resumo.imagensIgnoradas) alertas.push({ nivel: "info", texto: "Logotipos, imagens pequenas, excedentes ou incompatíveis podem ficar de fora. Compare com o PDF." });
  void novaChave;
  return { estado, alertas, resumo, dataPdf, fotos };
}

/** Parágrafos de um bloco de linhas: nova linha recuada, ou linha anterior curta que fechou com pontuação, ou salto vertical. */
export function agruparParagrafos(linhas: Linha[], opcoes: { curtaFechada?: boolean } = {}): Linha[][] {
  if (linhas.length === 0) return [];
  const minX = Math.min(...linhas.map((l) => l.x));
  const maxX1 = Math.max(...linhas.map((l) => l.x1));
  const passos = linhas.slice(1).map((l, i) => linhas[i]!.y - l.y).filter((d) => d > 0 && d < 40).sort((a, b) => a - b);
  // Passo normal entre linhas do mesmo parágrafo: quartil inferior dos saltos (robusto a poucos parágrafos); nunca acima de 1,6 × a fonte.
  const altura = [...linhas.map((l) => l.h)].sort((a, b) => a - b)[Math.floor(linhas.length / 2)]!;
  let passo = passos.length > 0 ? passos[Math.floor((passos.length - 1) * 0.25)]! : 0;
  if (passo === 0 || passo > altura * 1.6) passo = altura * 1.35;
  const grupos: Linha[][] = [[linhas[0]!]];
  for (let i = 1; i < linhas.length; i++) {
    const ant = linhas[i - 1]!, l = linhas[i]!;
    const recuada = l.x > minX + 8 && ant.x <= l.x - 8;
    const curtaFechada = opcoes.curtaFechada !== false && ant.x1 < maxX1 - 30 && /[.;:!?]$/u.test(ant.texto);
    const salto = passo > 0 && ant.pagina === l.pagina && ant.y - l.y > passo * 1.5;
    if (recuada || curtaFechada || salto) grupos.push([l]);
    else grupos[grupos.length - 1]!.push(l);
  }
  return grupos;
}
