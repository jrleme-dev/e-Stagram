// Variáveis públicas do Supabase (URL e chave publicável). Nunca ler service_role aqui.
export function obterEnvSupabase(): { url: string; chave: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chave) {
    throw new Error("Configuração do Supabase ausente (NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).");
  }
  return { url, chave };
}

// Cookies de sessão: HttpOnly (o JS do navegador nunca lê o token), Secure em produção, SameSite=Lax.
export function opcoesCookieSessao<T extends object>(opcoes: T | undefined): T & {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: string;
} {
  return {
    ...(opcoes as T),
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
}
