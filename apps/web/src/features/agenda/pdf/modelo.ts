// Modelo intermediário da leitura do PDF: o que a extração entrega e o que os leitores (Diária/Especial) consomem.
// Tudo aqui é dado puro: nada de HTML, nada de instrução. Coordenadas no sistema do PDF (origem embaixo, y cresce para cima).

export type Trecho = { x: number; y: number; w: number; h: number; texto: string; fonte: string };
export type Retangulo = { x0: number; y0: number; x1: number; y1: number; cor: string };
export type Segmento = { x0: number; y0: number; x1: number; y1: number };
export type LinkPdf = { x0: number; y0: number; x1: number; y1: number; url: string };

export type PaginaPdf = {
  numero: number;
  largura: number;
  altura: number;
  trechos: Trecho[];
  retangulos: Retangulo[];
  segmentos: Segmento[];
  links: LinkPdf[];
  imagens: number;
  fotos?: import("./fotos.ts").FotoImportada[];
};

export type Alerta = { nivel: "atencao" | "info"; texto: string };

export const LIMITES_PDF = {
  bytes: 4 * 1024 * 1024, // teto prático do corpo de uma Server Action na Vercel (~4,5 MB)
  paginas: 12,
  trechosPorPagina: 8000,
  retangulosPorPagina: 4000,
  linksPorPagina: 2000,
  operacoesPorPagina: 300_000,
  tempoMs: 10_000,
} as const;

// Erros de leitura: só o código vai para a tela; o detalhe interno nunca sai do servidor.
export type CodigoErroPdf =
  | "arquivo_vazio" | "arquivo_grande" | "nao_e_pdf" | "pdf_criptografado" | "pdf_com_recursos_ativos"
  | "muitas_paginas" | "tipo_diferente" | "pdf_complexo" | "pdf_ilegivel" | "tempo_esgotado" | "sem_texto";

export class ErroPdf extends Error {
  readonly codigo: CodigoErroPdf;
  constructor(codigo: CodigoErroPdf, causa?: unknown) {
    super(codigo, causa === undefined ? undefined : { cause: causa }); // a causa fica só no servidor (log), nunca na tela
    this.codigo = codigo;
  }
}

export const MENSAGEM_ERRO_PDF: Record<CodigoErroPdf, string> = {
  arquivo_vazio: "O arquivo está vazio.",
  arquivo_grande: "O PDF passa de 4 MB. Reduza o arquivo ou preencha a edição na conferência.",
  nao_e_pdf: "O arquivo não é um PDF válido.",
  pdf_criptografado: "O PDF está protegido por senha ou criptografia e não pode ser lido.",
  pdf_com_recursos_ativos: "O PDF contém scripts, ações automáticas ou anexos e foi recusado por segurança.",
  muitas_paginas: "O PDF tem mais de 12 páginas.",
  tipo_diferente: "O PDF não parece ser desse tipo de edição. Confira se escolheu Diária ou Especial.",
  pdf_complexo: "O PDF é complexo demais para a leitura automática.",
  pdf_ilegivel: "Não foi possível ler o PDF. Preencha a edição na conferência.",
  tempo_esgotado: "A leitura demorou demais e foi interrompida. Preencha a edição na conferência.",
  sem_texto: "O PDF não tem texto selecionável (talvez seja uma imagem). Preencha a edição na conferência.",
};
