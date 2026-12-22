// Gerador de PDFs SINTÉTICOS só para os testes (nenhum conteúdo real do Núcleo entra no repositório).
// Escreve um PDF mínimo e válido: fontes padrão, texto posicionado, retângulos, linhas e anotações de link.
export type Fonte = "reg" | "neg" | "ita" | "tit";
export type Op =
  | { t: "texto"; x: number; y: number; f: Fonte; tam: number; s: string }
  | { t: "ret"; x: number; y: number; w: number; h: number; cor: [number, number, number] }
  | { t: "linha"; x0: number; y0: number; x1: number; y1: number }
  | { t: "imagem"; x: number; y: number; w: number; h: number };
export type LinkSint = { x0: number; y0: number; x1: number; y1: number; url: string };
export type PaginaSint = { ops: Op[]; links?: LinkSint[] };

const NOMES: Record<Fonte, string> = { reg: "Helvetica", neg: "Helvetica-Bold", ita: "Helvetica-Oblique", tit: "FuturaBT-Medium" };
const ORDEM: Fonte[] = ["reg", "neg", "ita", "tit"];

// Texto em WinAnsi (latin1 + alguns sinais): escapa ( ) \ e converte o que sai do latin1.
function literal(s: string): string {
  const especiais: Record<string, string> = { "–": "\\226", "—": "\\227", "“": "\\223", "”": "\\224", "’": "\\222", "•": "\\225" };
  let saida = "";
  for (const c of s) {
    if (c === "(" || c === ")" || c === "\\") saida += "\\" + c;
    else if (especiais[c]) saida += especiais[c];
    else if (c.charCodeAt(0) > 255) saida += "?";
    else saida += c;
  }
  return `(${saida})`;
}

export function pdfSintetico(paginas: PaginaSint[], opcoes: { catalogoExtra?: string; trailerExtra?: string; corpoExtra?: string } = {}): Uint8Array {
  const objetos: string[] = [];
  const novo = (corpo: string) => { objetos.push(corpo); return objetos.length; };
  const catalogo = novo(""); // preenchido depois
  const arvore = novo("");
  const fontes = ORDEM.map((f) => novo(`<< /Type /Font /Subtype /Type1 /BaseFont /${NOMES[f]} /Encoding /WinAnsiEncoding >>`));
  const recursos = `<< /Font << ${ORDEM.map((f, i) => `/F${i} ${fontes[i]} 0 R`).join(" ")} >> >>`;
  const kids: number[] = [];
  for (const p of paginas) {
    let c = "";
    for (const op of p.ops) {
      if (op.t === "texto") c += `BT /F${ORDEM.indexOf(op.f)} ${op.tam} Tf 0 g ${op.x} ${op.y} Td ${literal(op.s)} Tj ET\n`;
      else if (op.t === "ret") c += `q ${op.cor.map((v) => (v / 255).toFixed(3)).join(" ")} rg ${op.x} ${op.y} ${op.w} ${op.h} re f Q\n`;
      else if (op.t === "linha") c += `q 0 G 0.5 w ${op.x0} ${op.y0} m ${op.x1} ${op.y1} l S Q\n`;
      else c += `q 0.5 g ${op.x} ${op.y} ${op.w} ${op.h} re f Q\n`;
    }
    const conteudo = novo(`<< /Length ${c.length} >>\nstream\n${c}endstream`);
    const anots = (p.links ?? []).map((l) => novo(`<< /Type /Annot /Subtype /Link /Rect [${l.x0} ${l.y0} ${l.x1} ${l.y1}] /Border [0 0 0] /A << /S /URI /URI ${literal(l.url)} >> >>`));
    const pg = novo(`<< /Type /Page /Parent ${arvore} 0 R /MediaBox [0 0 595 842] /Resources ${recursos} /Contents ${conteudo} 0 R${anots.length ? ` /Annots [${anots.map((a) => `${a} 0 R`).join(" ")}]` : ""} >>`);
    kids.push(pg);
  }
  objetos[catalogo - 1] = `<< /Type /Catalog /Pages ${arvore} 0 R ${opcoes.catalogoExtra ?? ""} >>`;
  objetos[arvore - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let saida = "%PDF-1.4\n";
  const posicoes: number[] = [];
  objetos.forEach((o, i) => { posicoes.push(saida.length); saida += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  if (opcoes.corpoExtra) saida += opcoes.corpoExtra + "\n";
  const xref = saida.length;
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root ${catalogo} 0 R ${opcoes.trailerExtra ?? ""} >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(saida, "latin1"));
}

// ---------------------------------------------------------------------------
// Edições de exemplo (texto inventado) com a mesma geometria dos PDFs reais: duas colunas, títulos em negrito,
// resumos em itálico, fundo escuro nos destaques, links por linha, quiz com "Resposta: Opção X.".
// ---------------------------------------------------------------------------
export const NUCLEO = "https://nucleo.grupocriar.com.br/central_noticias/visualizar_clippings/visualizar/";

const t = (x: number, y: number, f: Fonte, tam: number, s: string): Op => ({ t: "texto", x, y, f, tam, s });

export function diariaDeExemplo(data = "15/01/2027 - sexta-feira"): PaginaSint[] {
  const p1: PaginaSint = {
    ops: [
      t(14, 720, "tit", 40, "AGENDA"), t(9, 658, "tit", 62, "DIÁRIA"),
      { t: "ret", x: 0, y: 594, w: 278, h: 29, cor: [0, 0, 0] },
      t(15, 604, "tit", 16, data),
      t(29, 558, "tit", 22, "HOJE"),
      t(30, 527, "reg", 12, "Foram atendidos 12 (doze) chamados de exemplo"), t(14, 511, "reg", 12, "pelo setor fictício de testes;"),
      t(75, 326, "ita", 9, "Número de chamados atendidos."),
      t(34, 302, "reg", 12, "Foram criadas 3 (três) tarefas de exemplo no"), t(14, 286, "reg", 12, "Sistema Alfa, com revisão pela equipe de tes-"), t(14, 270, "reg", 12, "te e publicação no mesmo dia."),
      t(29, 181, "tit", 22, "QUIZ DIÁRIO"),
      t(26, 144, "reg", 12, "Qual é a cor do céu em um dia limpo, segundo"), t(26, 128, "reg", 12, "o exemplo de teste?"),
      t(26, 91, "reg", 12, "A) vermelho;"), t(26, 69, "reg", 12, "B) azul;"), t(26, 47, "reg", 12, "C) verde com bolinhas"), t(44, 33, "reg", 12, "amarelas."),
      t(323, 556, "tit", 22, "CLIPPING DO DIA"),
      // item 1 (fundo claro)
      t(315, 522, "neg", 11, "Taxa de exemplo cres-"), t(315, 509, "neg", 11, "ce 10% – Portal Alfa Digital"),
      t(315, 491, "ita", 10, "Resumo inventado do primeiro item, com linha"), t(315, 478, "ita", 10, "seguinte para teste."),
      // item 2 (destaque: fundo escuro)
      { t: "ret", x: 309, y: 440, w: 272, h: 30, cor: [0, 0, 0] },
      t(315, 458, "neg", 11, "Segundo item em destaque de exemplo"), t(315, 445, "neg", 11, "– Instagram Beta"),
      t(315, 420, "ita", 10, "Resumo do item em destaque."),
      // item 3 (link fora do Núcleo)
      t(315, 380, "neg", 11, "Terceiro item sem fonte no título"),
      t(315, 362, "ita", 10, "Resumo do terceiro item."),
    ],
    links: [
      { x0: 315, y0: 518, x1: 575, y1: 534, url: NUCLEO + "AAA1" }, { x0: 315, y0: 505, x1: 481, y1: 521, url: NUCLEO + "AAA1" },
      { x0: 315, y0: 487, x1: 578, y1: 501, url: NUCLEO + "AAA1" }, { x0: 315, y0: 474, x1: 480, y1: 488, url: NUCLEO + "AAA1" },
      { x0: 315, y0: 454, x1: 575, y1: 470, url: NUCLEO + "BBB2" }, { x0: 315, y0: 441, x1: 440, y1: 455, url: NUCLEO + "BBB2" }, { x0: 315, y0: 416, x1: 480, y1: 430, url: NUCLEO + "BBB2" },
      { x0: 315, y0: 376, x1: 575, y1: 392, url: "https://exemplo.invalid/fora" }, { x0: 315, y0: 358, x1: 500, y1: 372, url: "https://exemplo.invalid/fora" },
    ],
  };
  const p2: PaginaSint = {
    ops: [
      // coluna da esquerda: item 4 (continuação do fluxo) e depois a direita: Saúde + gabarito
      t(15, 780, "neg", 11, "Quarto item com título bem longo que quebra em"), t(15, 767, "neg", 11, "duas linhas – Portal Gama"),
      t(15, 749, "ita", 10, "Resumo do quarto item que fica na coluna da esquerda."),
      t(323, 800, "tit", 22, "SAÚDE E BEM-ESTAR"),
      t(315, 760, "neg", 11, "Evento de saúde de exemplo – Portal Delta"), t(315, 742, "ita", 10, "Resumo do evento de exemplo."),
      t(323, 400, "tit", 22, "QUIZ DIÁRIO"), t(315, 365, "neg", 12, "Resposta: Opção B."),
    ],
    links: [
      { x0: 15, y0: 763, x1: 280, y1: 790, url: NUCLEO + "CCC3" }, { x0: 15, y0: 745, x1: 280, y1: 758, url: NUCLEO + "CCC3" },
      { x0: 315, y0: 738, x1: 575, y1: 772, url: NUCLEO + "DDD4" },
    ],
  };
  return [p1, p2];
}

export function especialDeExemplo(): PaginaSint[] {
  const p1: PaginaSint = {
    ops: [
      t(14, 766, "tit", 42, "AGENDA"), t(9, 698, "tit", 65, "DIÁRIA"), t(17, 657, "reg", 40, "Especial"), t(15, 597, "tit", 16, "15/01/2027 - sexta-feira"),
      t(22, 545, "reg", 14, "Primeiro parágrafo de exemplo da edição especial, com texto"), t(22, 527, "reg", 14, "inventado para os testes."),
      t(22, 492, "reg", 14, "Segundo parágrafo, mais curto."),
      t(21, 450, "neg", 15, "Visão geral do exemplo"),
      t(21, 415, "reg", 14, "Parágrafo depois do título."),
      t(21, 380, "neg", 15, "1. Primeiro ponto numerado"),
      t(21, 345, "reg", 14, "Texto do primeiro ponto, que continua na"),
      t(21, 327, "reg", 14, "linha seguinte sem ponto final"),
      t(140, 300, "ita", 9, "Legenda de imagem ignorada."),
      // tabela 2 colunas
      t(125, 250, "neg", 14, "Alteração"), t(412, 250, "neg", 14, "Impacto"),
      t(29, 220, "ita", 14, "Mudança A de exemplo"), t(312, 220, "ita", 14, "Efeito A de exemplo"),
      t(29, 204, "ita", 14, "continua na segunda linha."),
      t(29, 150, "ita", 14, "Mudança B de exemplo"), t(312, 150, "ita", 14, "Efeito B de exemplo"),
      { t: "linha", x0: 15, y0: 263, x1: 581, y1: 263 }, { t: "linha", x0: 15, y0: 240, x1: 581, y1: 240 },
      { t: "linha", x0: 15, y0: 170, x1: 581, y1: 170 }, { t: "linha", x0: 15, y0: 120, x1: 581, y1: 120 },
      { t: "linha", x0: 15, y0: 120, x1: 15, y1: 263 }, { t: "linha", x0: 298, y0: 120, x1: 298, y1: 263 }, { t: "linha", x0: 581, y0: 120, x1: 581, y1: 263 },
    ],
  };
  const p2: PaginaSint = {
    ops: [
      t(21, 805, "neg", 15, "2. Segundo ponto numerado"),
      t(21, 770, "reg", 14, "O último parágrafo da página dois, de exemplo."),
    ],
  };
  return [p1, p2];
}
