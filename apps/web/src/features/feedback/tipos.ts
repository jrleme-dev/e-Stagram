// Constantes e validação dos tickets de sugestão e problema. O banco (abrir_ticket) é a barreira final.

export const TIPOS_TICKET = [
  { valor: "sugestao", rotulo: "Sugestão" },
  { valor: "bug", rotulo: "Problema" },
] as const;
export type TipoTicket = (typeof TIPOS_TICKET)[number]["valor"];
export const ROTULO_TIPO: Record<TipoTicket, string> = { sugestao: "Sugestão", bug: "Problema" };

export const STATUS_TICKET = [
  { valor: "aberto", rotulo: "Aberto" },
  { valor: "em_analise", rotulo: "Em análise" },
  { valor: "resolvido", rotulo: "Resolvido" },
  { valor: "descartado", rotulo: "Descartado" },
] as const;
export type StatusTicket = (typeof STATUS_TICKET)[number]["valor"];
export const ROTULO_STATUS: Record<StatusTicket, string> = Object.fromEntries(STATUS_TICKET.map((x) => [x.valor, x.rotulo])) as Record<StatusTicket, string>;

export const TITULO_MIN = 3;
export const TITULO_MAX = 100;
export const DESCRICAO_MIN = 10;
export const DESCRICAO_MAX = 2000;
export const NOTA_MAX = 500;

export const ehTipoTicket = (v: unknown): v is TipoTicket => v === "sugestao" || v === "bug";
export const ehStatusTicket = (v: unknown): v is StatusTicket => STATUS_TICKET.some((x) => x.valor === v);

const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
export const temControle = (t: string) => CONTROLE.test(t);

// Só aceita caminho interno do app (sem host, sem query): é o que o banco também exige.
const CAMINHO = /^\/[A-Za-z0-9/_.@~%-]*$/;
export function caminhoSeguro(v: unknown): string | undefined {
  return typeof v === "string" && v.length <= 200 && CAMINHO.test(v) && !v.startsWith("//") ? v : undefined;
}

export type DadosTicket = { tipo: TipoTicket; titulo: string; descricao: string; pagina?: string };

export function validarTicket(entrada: { tipo: unknown; titulo: unknown; descricao: unknown; pagina?: unknown }): { ok: true; dados: DadosTicket } | { ok: false; erro: string } {
  if (!ehTipoTicket(entrada.tipo)) return { ok: false, erro: "Escolha se é uma sugestão ou um problema." };
  if (typeof entrada.titulo !== "string" || typeof entrada.descricao !== "string") return { ok: false, erro: "Preencha o título e a descrição." };
  const titulo = entrada.titulo.replace(/\s+/g, " ").trim();
  const descricao = entrada.descricao.trim();
  const nt = Array.from(titulo).length;
  const nd = Array.from(descricao).length;
  if (nt < TITULO_MIN || nt > TITULO_MAX) return { ok: false, erro: `O título precisa ter de ${TITULO_MIN} a ${TITULO_MAX} caracteres.` };
  if (nd < DESCRICAO_MIN || nd > DESCRICAO_MAX) return { ok: false, erro: `A descrição precisa ter de ${DESCRICAO_MIN} a ${DESCRICAO_MAX} caracteres.` };
  if (temControle(titulo) || temControle(descricao)) return { ok: false, erro: "O texto tem caracteres que não são aceitos." };
  return { ok: true, dados: { tipo: entrada.tipo, titulo, descricao, pagina: caminhoSeguro(entrada.pagina) } };
}

export type MeuTicket = { id: string; tipo: TipoTicket; titulo: string; status: StatusTicket; nota_admin: string | null; criado_em: string };
export type TicketAdmin = MeuTicket & { descricao: string; pagina: string | null; autor_usuario: string; autor_nome: string };
export type EstadoTicket = { erro?: string; ok?: string };
export type ResultadoTicket = { ok: true } | { ok: false; erro: string };
