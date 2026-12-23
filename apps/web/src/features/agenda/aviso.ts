// Aviso da Agenda no feed Geral (ticket 52). O banco cria o post sozinho quando uma edição é publicada; aqui só
// validamos o que ele devolve antes de chegar à tela. Sem "server-only": serve ao servidor, ao navegador e aos testes.
import { ehData, ehUuidTexto, textoLimpo, TIPOS_EDICAO, type TipoEdicao } from "./tipos.ts";

export type AvisoAgenda = { id: string; tipo: TipoEdicao; data: string; titulo: string };

export function parseAvisoAgenda(v: unknown): AvisoAgenda | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const tipo = TIPOS_EDICAO.find((t) => t === o.tipo);
  const titulo = textoLimpo(o.titulo, 160, { linha: true });
  if (!ehUuidTexto(o.id) || !tipo || !ehData(o.data) || titulo === null) return null;
  return { id: o.id, tipo, data: o.data, titulo };
}
