// Extração do PDF (somente servidor). Usa unpdf (pdf.js sem rede, sem worker, sem avaliar código do PDF).
// Entrega um modelo de dados puro (modelo.ts); nada do conteúdo vira HTML nem instrução.
import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { ErroPdf, LIMITES_PDF, type LinkPdf, type PaginaPdf, type Retangulo, type Segmento, type Trecho } from "./modelo.ts";
import { caixaFoto, ordenarFotos, type CaixaFoto, type FotoImportada } from "./fotos.ts";
import { normalizarFoto } from "./normalizarFoto.ts";
import { validarBytes } from "./validar.ts";

type Matriz = [number, number, number, number, number, number];
const multiplicar = (a: Matriz, b: Matriz): Matriz => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
const corRgb = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

/** Lê as páginas. Tempo, páginas e tamanhos são limitados; qualquer estouro vira ErroPdf. */
export async function extrairPaginas(dados: Uint8Array, incluirFotos = false): Promise<PaginaPdf[]> {
  validarBytes(dados);
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const limite = new Promise<never>((_, rejeitar) => {
    temporizador = setTimeout(() => rejeitar(new ErroPdf("tempo_esgotado")), LIMITES_PDF.tempoMs);
  });
  try {
    return await Promise.race([lerTudo(dados, incluirFotos), limite]);
  } catch (e) {
    if (e instanceof ErroPdf) throw e;
    throw new ErroPdf(e instanceof Error && e.name === "PasswordException" ? "pdf_criptografado" : "pdf_ilegivel", e);
  } finally {
    if (temporizador) clearTimeout(temporizador);
  }
}

async function lerTudo(dados: Uint8Array, incluirFotos: boolean): Promise<PaginaPdf[]> {
  // Cópia: o pdf.js assume a posse do buffer. verbosity 0 cala avisos de decodificadores de imagem que não usamos.
  const pdf = await getDocumentProxy(new Uint8Array(dados), { fontExtraProperties: true, verbosity: 0, maxImageSize: 4_000_000 });
  try {
    if (pdf.numPages > LIMITES_PDF.paginas) throw new ErroPdf("muitas_paginas");
    // Conteúdo ativo escondido em objetos comprimidos (a varredura de bytes não alcança): confere pelo próprio leitor.
    const temJs = await pdf.hasJSActions().catch(() => false);
    const acoes = await pdf.getJSActions().catch(() => null);
    const anexos = await pdf.getAttachments().catch(() => null);
    const abertura = (await pdf.getOpenAction().catch(() => null)) as { action?: unknown } | null;
    if (temJs || pdf.isPureXfa || (acoes && Object.keys(acoes).length > 0) || (anexos && Object.keys(anexos).length > 0) || abertura?.action) {
      throw new ErroPdf("pdf_com_recursos_ativos");
    }
    const { OPS } = await getResolvedPDFJS();
    const paginas: PaginaPdf[] = [];
    let vagas = incluirFotos ? 8 : 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      const pagina = await lerPagina(pdf, n, OPS, vagas);
      vagas -= pagina.fotos?.length ?? 0;
      paginas.push(pagina);
    }
    if (paginas.every((p) => p.trechos.length === 0)) throw new ErroPdf("sem_texto");
    return paginas;
  } finally {
    void Promise.resolve(pdf.loadingTask.destroy()).catch(() => undefined);
  }
}

type Operadores = Record<string, number>;
type PaginaProxy = Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>["getPage"]>>;

async function lerPagina(pdf: Awaited<ReturnType<typeof getDocumentProxy>>, numero: number, OPS: Operadores, vagas: number): Promise<PaginaPdf> {
  const pagina: PaginaProxy = await pdf.getPage(numero);
  const [vx0, vy0, vx1, vy1] = pagina.view as number[];
  const operacoes = await pagina.getOperatorList();
  if (operacoes.fnArray.length > LIMITES_PDF.operacoesPorPagina) throw new ErroPdf("pdf_complexo");

  // Nome real da fonte (BaseFont): só assim se sabe o que é negrito, itálico e fonte de título.
  const nomes = new Map<string, string>();
  const nomeDaFonte = (id: string): string => {
    const guardado = nomes.get(id);
    if (guardado !== undefined) return guardado;
    let nome = "";
    try {
      const obj = pagina.commonObjs.get(id) as { name?: unknown } | undefined;
      if (obj && typeof obj.name === "string") nome = obj.name.slice(0, 120);
    } catch { /* fonte não resolvida: fica sem nome */ }
    nomes.set(id, nome);
    return nome;
  };

  const conteudo = await pagina.getTextContent({ includeMarkedContent: false });
  const trechos: Trecho[] = [];
  for (const item of conteudo.items) {
    if (!("str" in item) || item.str.length === 0 || item.str.length > 2000) continue;
    const t = item.transform as number[];
    trechos.push({ x: t[4]!, y: t[5]!, w: item.width, h: Math.abs(item.height) || Math.abs(t[3]!), texto: item.str, fonte: nomeDaFonte(item.fontName) });
    if (trechos.length > LIMITES_PDF.trechosPorPagina) throw new ErroPdf("pdf_complexo");
  }

  // Retângulos preenchidos (com cor) e segmentos finos (linhas de tabela), na posição final da página.
  const retangulos: Retangulo[] = [];
  const segmentos: Segmento[] = [];
  let imagens = 0;
  const candidatas: Array<CaixaFoto & { fonte: unknown }> = [];
  const fotos: FotoImportada[] = [];
  let ctm: Matriz = [1, 0, 0, 1, 0, 0];
  const pilha: Matriz[] = [];
  let cor = "#000000";
  const preenche = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const traca = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  for (let i = 0; i < operacoes.fnArray.length; i++) {
    const fn = operacoes.fnArray[i]!;
    const a = operacoes.argsArray[i] as unknown[];
    if (fn === OPS.save) pilha.push(ctm);
    else if (fn === OPS.restore) ctm = pilha.pop() ?? ctm;
    else if (fn === OPS.transform && Array.isArray(a) && a.length === 6) ctm = multiplicar(ctm, a as Matriz);
    else if (fn === OPS.setFillRGBColor && Array.isArray(a)) cor = typeof a[0] === "string" ? String(a[0]).slice(0, 9) : corRgb(Number(a[0]), Number(a[1]), Number(a[2]));
    else if (fn === OPS.setFillGray && Array.isArray(a)) { const g = Number(a[0]) * (Number(a[0]) <= 1 ? 255 : 1); cor = corRgb(g, g, g); }
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) {
      imagens++;
      if (vagas && candidatas.length < 24 && fn !== OPS.paintImageMaskXObject && a?.[0]) {
        const caixa = caixaFoto(ctm, numero, vx1 - vx0, vy1 - vy0);
        if (caixa) candidatas.push({ ...caixa, fonte: a[0] });
      }
    }
    else if (fn === OPS.constructPath && Array.isArray(a) && typeof a[0] === "number") {
      const caixa = a[2] as number[] | undefined;
      if (!caixa || caixa.length < 4 || caixa.some((v) => typeof v !== "number" || !Number.isFinite(v))) continue;
      const pts = [[caixa[0]!, caixa[1]!], [caixa[2]!, caixa[3]!]].map(([x, y]) => [ctm[0] * x! + ctm[2] * y! + ctm[4], ctm[1] * x! + ctm[3] * y! + ctm[5]] as const);
      const x0 = Math.min(pts[0]![0], pts[1]![0]), x1 = Math.max(pts[0]![0], pts[1]![0]);
      const y0 = Math.min(pts[0]![1], pts[1]![1]), y1 = Math.max(pts[0]![1], pts[1]![1]);
      const fino = x1 - x0 <= 1.5 || y1 - y0 <= 1.5;
      if (preenche.has(a[0]) && retangulos.length < LIMITES_PDF.retangulosPorPagina) retangulos.push({ x0, y0, x1, y1, cor });
      if ((traca.has(a[0]) || (preenche.has(a[0]) && fino)) && fino && segmentos.length < LIMITES_PDF.retangulosPorPagina) segmentos.push({ x0, y0, x1, y1 });
    }
  }

  const anotacoes = await pagina.getAnnotations().catch(() => []);
  const links: LinkPdf[] = [];
  for (const an of anotacoes as Array<{ subtype?: string; url?: unknown; rect?: number[] }>) {
    if (an.subtype !== "Link" || typeof an.url !== "string" || !an.rect || an.rect.length < 4 || links.length >= LIMITES_PDF.linksPorPagina) continue;
    const [r0, r1, r2, r3] = an.rect as [number, number, number, number];
    links.push({ x0: Math.min(r0, r2), y0: Math.min(r1, r3), x1: Math.max(r0, r2), y1: Math.max(r1, r3), url: an.url.slice(0, 600) });
  }

  for (const c of ordenarFotos(candidatas, vx1 - vx0)) {
    if (fotos.length >= vagas) break;
    try {
      let obj = c.fonte;
      if (typeof obj === "string") {
        const nome = obj;
        const cache = nome.startsWith("g_") ? pagina.commonObjs : pagina.objs;
        obj = await new Promise<unknown>((resolve) => {
          const timer = setTimeout(() => resolve(null), 300);
          cache.get(nome, (valor: unknown) => { clearTimeout(timer); resolve(valor); });
        });
      }
      const foto = await normalizarFoto(obj);
      if (foto) fotos.push(foto);
    } catch { /* Uma imagem incompatível não deve impedir a leitura do texto. */ }
  }
  return { fotos, numero, largura: vx1 - vx0, altura: vy1 - vy0, trechos, retangulos, segmentos, links, imagens };
}
