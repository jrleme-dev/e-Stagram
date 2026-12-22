// Validação do arquivo antes de qualquer leitura. Só olha bytes; nada é interpretado como PDF aqui.
import { ErroPdf, LIMITES_PDF } from "./modelo.ts";

// Nomes (chaves) do PDF que indicam conteúdo ativo, anexo ou criptografia. Procurados fora dos corpos de "stream",
// onde ficam os dicionários, e depois de decodificar escapes de nome (#41 = "A").
const PROIBIDOS = /\/(JavaScript|JS|Launch|OpenAction|AA|EmbeddedFiles?|RichMedia|XFA|SubmitForm|ImportData|GoToR|GoToE|Encrypt)(?![A-Za-z0-9])/;

function semCorpoDeStreams(texto: string): string {
  // Corpos binários (imagens, fontes, páginas comprimidas) podem conter qualquer sequência por acaso: ficam de fora.
  // Varredura linear com indexOf (uma expressão regular preguiçosa seria quadrática num arquivo cheio de "stream").
  let saida = "";
  let pos = 0;
  while (pos < texto.length) {
    let ini = texto.indexOf("stream", pos);
    while (ini >= 0 && (texto.startsWith("endstream", ini - 3) || !/^stream\r?\n/.test(texto.slice(ini, ini + 8)))) ini = texto.indexOf("stream", ini + 6);
    if (ini < 0) { saida += texto.slice(pos); break; }
    const corpo = texto.indexOf("\n", ini) + 1;
    saida += texto.slice(pos, corpo);
    const fim = texto.indexOf("endstream", corpo);
    if (fim < 0) break; // corpo sem fim: o resto é tratado como corpo
    pos = fim;
  }
  return saida;
}

function decodificarNomes(texto: string): string {
  return texto.replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
}

/** Confere tamanho, assinatura e nomes proibidos. Lança ErroPdf com um código curto. */
export function validarBytes(dados: Uint8Array): void {
  if (dados.byteLength === 0) throw new ErroPdf("arquivo_vazio");
  if (dados.byteLength > LIMITES_PDF.bytes) throw new ErroPdf("arquivo_grande");
  const cabecalho = String.fromCharCode(...dados.subarray(0, 5));
  if (cabecalho !== "%PDF-") throw new ErroPdf("nao_e_pdf");
  const texto = decodificarNomes(semCorpoDeStreams(Buffer.from(dados).toString("latin1")));
  const m = PROIBIDOS.exec(texto);
  if (m) throw new ErroPdf(m[1] === "Encrypt" ? "pdf_criptografado" : "pdf_com_recursos_ativos");
}
