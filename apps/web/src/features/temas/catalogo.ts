// Catálogo dos temas de post (ticket 68). Fonte única: packages/design-tokens (temas-post.json), gerada em temas-post.generated.ts.
// Identificador desconhecido (tema novo que este cliente ainda não tem, dado corrompido) vira "sem tema": o post aparece normal.
import { TEMAS_POST, TETO_TEMA_POST, type NoTema, type TemaPost } from "@e-stagram/design-tokens/temas-post.generated";

export { TEMAS_POST, TETO_TEMA_POST };
export type { NoTema, TemaPost };

const POR_ID: ReadonlyMap<string, TemaPost> = new Map(TEMAS_POST.map((t) => [t.id, t]));

export function temaPorId(id: unknown): TemaPost | undefined {
  return typeof id === "string" ? POR_ID.get(id) : undefined;
}

/** Normaliza o valor vindo de formulário ou do banco: id conhecido ou null. */
export function idTemaOuNulo(v: unknown): string | null {
  return temaPorId(typeof v === "string" ? v.trim() : v)?.id ?? null;
}

/** Só post comum (nem Evento, nem aviso da Agenda, nem enquete) aceita tema; o banco revalida. */
export function aceitaTema(p: { evento?: unknown; agenda?: unknown; enquete?: unknown }): boolean {
  return !p.evento && !p.agenda && !p.enquete;
}

export const MENSAGENS_TEMA: Record<string, string> = {
  tema_invalido: "Esse tema não existe. Escolha um da lista.",
  tema_indisponivel: "Este post não aceita tema.",
  limite_temas: `Você já aplicou ${TETO_TEMA_POST.aplicacoes} temas nas últimas ${TETO_TEMA_POST.horas} horas. Publique sem tema ou tente mais tarde.`,
};
