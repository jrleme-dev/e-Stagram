// Cursores das listas de interações. Opacos (base64url), validados antes de chegar ao banco; a segurança
// não depende deles (a RLS e as funções do banco decidem o que cada pessoa vê).
const RE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ler(valor: unknown): Record<string, unknown> | null {
  if (typeof valor !== "string" || valor.length === 0 || valor.length > 300) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(valor)) return null;
  try {
    const obj: unknown = JSON.parse(Buffer.from(valor, "base64url").toString("utf8"));
    return typeof obj === "object" && obj !== null ? (obj as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export type CursorTempo = { criadoEm: string; id: string };
export type CursorNome = { nome: string; id: string };

export const codificarTempo = (c: CursorTempo) => Buffer.from(JSON.stringify({ e: c.criadoEm, i: c.id }), "utf8").toString("base64url");
export const codificarNome = (c: CursorNome) => Buffer.from(JSON.stringify({ n: c.nome, i: c.id }), "utf8").toString("base64url");

export function decodificarTempo(valor: unknown): CursorTempo | null {
  const o = ler(valor);
  if (!o || typeof o.e !== "string" || typeof o.i !== "string") return null;
  if (!RE_TIMESTAMP.test(o.e) || !RE_UUID.test(o.i)) return null;
  return { criadoEm: o.e, id: o.i.toLowerCase() };
}

export function decodificarNome(valor: unknown): CursorNome | null {
  const o = ler(valor);
  if (!o || typeof o.n !== "string" || typeof o.i !== "string") return null;
  if (o.n.length === 0 || o.n.length > 200 || !RE_UUID.test(o.i)) return null;
  return { nome: o.n, id: o.i.toLowerCase() };
}

export const ehUuid = (v: unknown): v is string => typeof v === "string" && RE_UUID.test(v);
