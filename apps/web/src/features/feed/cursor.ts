// Cursor opaco da paginação: (criado_em, id) do último post da página. Fica em base64url só para não virar contrato
// público; a segurança não depende de esconder nada (a RLS decide o que cada pessoa enxerga). Mantemos o texto do
// timestamp exatamente como o banco devolveu, para não perder os microssegundos e repetir ou pular posts.
const RE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Cursor = { criadoEm: string; id: string };

export function codificarCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify({ e: c.criadoEm, i: c.id }), "utf8").toString("base64url");
}

export function decodificarCursor(valor: unknown): Cursor | null {
  if (typeof valor !== "string" || valor.length === 0 || valor.length > 200) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(valor)) return null;
  try {
    const obj: unknown = JSON.parse(Buffer.from(valor, "base64url").toString("utf8"));
    if (typeof obj !== "object" || obj === null) return null;
    const { e, i } = obj as Record<string, unknown>;
    if (typeof e !== "string" || typeof i !== "string") return null;
    if (!RE_TIMESTAMP.test(e) || !RE_UUID.test(i)) return null;
    return { criadoEm: e, id: i.toLowerCase() };
  } catch {
    return null;
  }
}
