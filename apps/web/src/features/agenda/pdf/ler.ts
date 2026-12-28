// Leitura automática do PDF da Agenda (ticket 49b). Só servidor. Sem IA, sem OCR, sem rede, sem chave.
// Entra um arquivo (bytes) e sai um rascunho para conferência + alertas. Nada aqui decide permissão nem publica.
import type { TipoEdicao } from "../tipos.ts";
import { lerDiaria } from "./diaria.ts";
import { lerEspecial } from "./especial.ts";
import { extrairPaginas } from "./extrair.ts";
import { ErroPdf, type PaginaPdf } from "./modelo.ts";
import type { LeituraPdf } from "./resultado.ts";

export type OpcoesLeitura = { tipo: TipoEdicao; dataEscolhida: string; nomeArquivo?: string; titulo?: string };

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().trim();

/** A faixa da Especial traz a palavra "Especial" em letra grande na primeira página; a da Diária não. */
export function tipoDoPdf(paginas: PaginaPdf[]): TipoEdicao {
  const primeira = paginas[0];
  const especial = primeira?.trechos.some((t) => semAcento(t.texto) === "ESPECIAL" && t.h >= 25) ?? false;
  return especial ? "especial" : "diaria";
}

export function lerPaginas(paginas: PaginaPdf[], op: OpcoesLeitura): LeituraPdf {
  if (tipoDoPdf(paginas) !== op.tipo) throw new ErroPdf("tipo_diferente");
  return op.tipo === "diaria" ? lerDiaria(paginas, op) : lerEspecial(paginas, op);
}

export async function lerPdfAgenda(dados: Uint8Array, op: OpcoesLeitura): Promise<LeituraPdf> {
  return lerPaginas(await extrairPaginas(dados, op.tipo === "diaria"), op);
}
