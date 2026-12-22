// Gerador de .ics (RFC 5545) para "Adicionar ao calendário". Sem "server-only": testado em Node.
// Texto escapado (\ ; , e quebras), CR/LF e controles removidos, UID estável, linhas dobradas em 75 bytes.
import { dataSP, linkSeguro, proximoDia, type Evento } from "./tipos.ts";

const CRLF = "\r\n";

export function escaparTexto(v: string): string {
  return v
    .replace(/\r\n|\r|\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/** Dobra a linha em no máximo 75 bytes UTF-8, sem partir um caractere no meio; continuação começa com espaço. */
export function dobrarLinha(linha: string): string {
  const enc = new TextEncoder();
  if (enc.encode(linha).length <= 75) return linha;
  const partes: string[] = [];
  let atual = "";
  let bytes = 0;
  let limite = 75;
  for (const ch of linha) {
    const b = enc.encode(ch).length;
    if (bytes + b > limite) {
      partes.push(atual);
      atual = "";
      bytes = 0;
      limite = 74; // o espaço da continuação conta 1 byte
    }
    atual += ch;
    bytes += b;
  }
  if (atual) partes.push(atual);
  return partes.join(CRLF + " ");
}

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const soDigitos = (data: string) => data.replace(/-/g, "");

export type EventoIcs = Pick<Evento, "id" | "titulo" | "descricao" | "inicio" | "fim" | "diaInteiro" | "local" | "link">;

export function gerarIcs(e: EventoIcs, agora: Date): string {
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//e-Stagram//Eventos//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT"];
  linhas.push(`UID:evento-${e.id}@e-stagram`);
  linhas.push(`DTSTAMP:${utc(agora)}`);
  if (e.diaInteiro) {
    const primeiro = dataSP(e.inicio);
    const ultimo = e.fim ? dataSP(e.fim) : primeiro;
    linhas.push(`DTSTART;VALUE=DATE:${soDigitos(primeiro)}`);
    linhas.push(`DTEND;VALUE=DATE:${soDigitos(proximoDia(ultimo))}`); // fim exclusivo
  } else {
    linhas.push(`DTSTART:${utc(new Date(e.inicio))}`);
    if (e.fim) linhas.push(`DTEND:${utc(new Date(e.fim))}`);
  }
  linhas.push(`SUMMARY:${escaparTexto(e.titulo)}`);
  linhas.push(`LOCATION:${escaparTexto(e.local)}`);
  const link = linkSeguro(e.link);
  const descricao = [e.descricao.trim(), link ? `Link: ${link}` : ""].filter(Boolean).join("\n\n");
  if (descricao) linhas.push(`DESCRIPTION:${escaparTexto(descricao)}`);
  if (link) linhas.push(`URL:${link.replace(/[\u0000-\u001f\u007f]/g, "")}`);
  linhas.push("END:VEVENT", "END:VCALENDAR");
  return linhas.map(dobrarLinha).join(CRLF) + CRLF;
}
