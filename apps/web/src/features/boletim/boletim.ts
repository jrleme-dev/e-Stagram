// Boletim de novidades (ticket 53): o banco devolve só o boletim mais novo ainda não lido por quem pediu, com os itens do papel
// dela. Aqui o formato é conferido de novo (nada de HTML: o texto é renderizado como texto pelo React) antes de ir à tela.
export type ItemBoletim = { titulo: string; texto: string };
export type Boletim = {
  id: string; versao: string; titulo: string; resumo: string | null; nome: string; itens: ItemBoletim[];
  /** Ticket 69: o popup mostra o campo "Preencha sua data de aniversário" (calculado no servidor; não vem do banco do boletim). */
  pedeAniversario?: boolean;
};

/** O boletim que apresenta os aniversários traz um item com este título; só nele o popup pede a data (quem já informou não é perguntado). */
export const TITULO_ITEM_ANIVERSARIO = "Aniversários";
export const temItemAniversario = (b: Boletim) => b.itens.some((i) => i.titulo === TITULO_ITEM_ANIVERSARIO);

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ehUuid = (v: unknown): v is string => typeof v === "string" && RE_UUID.test(v);
const texto = (v: unknown, max: number): v is string => typeof v === "string" && v.length >= 1 && v.length <= max;

export function lerBoletim(bruto: unknown): Boletim | null {
  if (!bruto || typeof bruto !== "object") return null;
  const b = bruto as Record<string, unknown>;
  if (!ehUuid(b.id) || !texto(b.versao, 40) || !texto(b.titulo, 80) || !texto(b.nome, 120)) return null;
  if (b.resumo !== null && b.resumo !== undefined && !texto(b.resumo, 200)) return null;
  if (!Array.isArray(b.itens) || b.itens.length < 1 || b.itens.length > 20) return null;
  const itens: ItemBoletim[] = [];
  for (const i of b.itens) {
    if (!i || typeof i !== "object") return null;
    const { titulo, texto: t } = i as Record<string, unknown>;
    if (!texto(titulo, 60) || !texto(t, 240)) return null;
    itens.push({ titulo, texto: t });
  }
  return { id: b.id, versao: b.versao, titulo: b.titulo, resumo: typeof b.resumo === "string" ? b.resumo : null, nome: b.nome, itens };
}

/** "Maria Souza" -> "Maria". */
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;
