// Resultado comum dos leitores. O `estado` é o mesmo do editor: sai daqui direto para o rascunho (validado pelo banco).
import type { EstadoEditor } from "../rascunho.ts";
import type { Alerta } from "./modelo.ts";

export type ResumoLeitura = {
  paginas: number;
  noticias: number;
  saude: number;
  outros: number;
  destaques: number;
  links: number;
  paragrafos: number;
  blocos: number;
  quiz: boolean;
  gabarito: boolean;
  imagensIgnoradas: number;
};

export type LeituraPdf = {
  fotos?: import("./fotos.ts").FotoImportada[];
  estado: EstadoEditor;
  alertas: Alerta[];
  resumo: ResumoLeitura;
  dataPdf: string | null; // AAAA-MM-DD lida do PDF
};

export const resumoVazio = (paginas: number): ResumoLeitura => ({
  paginas, noticias: 0, saude: 0, outros: 0, destaques: 0, links: 0, paragrafos: 0, blocos: 0, quiz: false, gabarito: false, imagensIgnoradas: 0,
});

/** Corta no limite do banco e avisa (nunca perde texto em silêncio). */
export function cortar(texto: string, max: number, alertas: Alerta[], rotulo: string): string {
  const letras = Array.from(texto);
  if (letras.length <= max) return texto;
  alertas.push({ nivel: "atencao", texto: `${rotulo} passou de ${max} caracteres e foi cortado. Confira o texto.` });
  return letras.slice(0, max - 1).join("").trimEnd() + "…";
}

export function dataBr(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/** "21/12/2026" → "2026-12-21" (null se não for uma data real). */
export function isoDeDataBr(d: string, m: string, a: string): string | null {
  const iso = `${a}-${m}-${d}`;
  const t = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(iso) ? iso : null;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** Data no nome do arquivo: "21_de_dezembro_de_2026.pdf", "21-12-2026", "2026-12-21". */
export function dataDoNomeDeArquivo(nome: string): string | null {
  const n = nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[_\s]+/g, " ");
  let m = /(\d{1,2}) de ([a-z]+) de (\d{4})/.exec(n);
  if (m) {
    const mes = MESES.map((x) => x.normalize("NFD").replace(/\p{M}/gu, "")).indexOf(m[2]!);
    if (mes >= 0) return isoDeDataBr(m[1]!.padStart(2, "0"), String(mes + 1).padStart(2, "0"), m[3]!);
  }
  m = /(\d{2})[-/. ](\d{2})[-/. ](\d{4})/.exec(n);
  if (m) return isoDeDataBr(m[1]!, m[2]!, m[3]!);
  m = /(\d{4})[-/. ](\d{2})[-/. ](\d{2})/.exec(n);
  if (m) return isoDeDataBr(m[3]!, m[2]!, m[1]!);
  return null;
}
