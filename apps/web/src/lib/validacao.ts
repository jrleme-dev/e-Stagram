// Validação de entrada no servidor. Espelha as regras do banco (que continua sendo a barreira final).
export const VERSAO_DOCUMENTOS = "2026-12-19";

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const USUARIO = /^[a-z0-9_][a-z0-9_.]{1,28}[a-z0-9_]$/;

export function normalizarEmail(v: unknown): string {
  return typeof v === "string" ? v.trim().toLowerCase() : "";
}

export function emailValido(v: string): boolean {
  return v.length <= 254 && EMAIL.test(v);
}

export function normalizarUsuario(v: unknown): string {
  return typeof v === "string" ? v.trim().toLowerCase().replace(/^@/, "") : "";
}

export function usuarioValido(v: string): boolean {
  return USUARIO.test(v) && !v.includes("..");
}

export type IdentificadorLogin = { tipo: "email" | "usuario"; valor: string };

/** Entrada do login: e-mail ou @usuário (o @ inicial é opcional). Qualquer outra coisa devolve nulo. */
export function identificadorDeLogin(v: unknown): IdentificadorLogin | null {
  const t = normalizarEmail(v);
  if (t.includes("@") && !t.startsWith("@")) return emailValido(t) ? { tipo: "email", valor: t } : null;
  const u = normalizarUsuario(t);
  return usuarioValido(u) ? { tipo: "usuario", valor: u } : null;
}

export function nomeValido(v: unknown): v is string {
  return typeof v === "string" && v.trim().length >= 1 && v.trim().length <= 60;
}

// Mínimo de 8 (spec). O máximo evita custo de hash e abuso (bcrypt do Supabase corta em 72 bytes).
export function senhaValida(v: unknown): v is string {
  return typeof v === "string" && v.length >= 8 && new TextEncoder().encode(v).length <= 72;
}

export function codigoTotpValido(v: unknown): v is string {
  return typeof v === "string" && /^\d{6}$/.test(v);
}

export function textoCampo(fd: FormData, nome: string, max = 500): string {
  const v = fd.get(nome);
  return typeof v === "string" ? v.slice(0, max) : "";
}

// Token do link de recuperação (token_hash do Supabase): só caracteres seguros e tamanho plausível.
export function tokenRecuperacaoValido(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(v);
}
