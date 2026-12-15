import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { obterEnvSupabase, opcoesCookieSessao } from "./env";

export type SessaoProxy = {
  resposta: NextResponse;
  usuarioId: string | null;
  aal: "aal1" | "aal2" | null;
};

// Renova a sessão (cookies) e devolve o que o proxy precisa para decisões otimistas de rota.
// A autorização de verdade é do banco (RLS) e das páginas/ações; o proxy só evita telas inúteis.
export async function atualizarSessao(request: NextRequest, cabecalhos: Headers): Promise<SessaoProxy> {
  const { url, chave } = obterEnvSupabase();
  let resposta = NextResponse.next({ request: { headers: cabecalhos } });

  const supabase = createServerClient(url, chave, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(lista) {
        for (const { name, value } of lista) request.cookies.set(name, value);
        resposta = NextResponse.next({ request: { headers: cabecalhos } });
        for (const { name, value, options } of lista) resposta.cookies.set(name, value, opcoesCookieSessao(options));
      },
    },
  });

  // getClaims valida a assinatura do JWT (JWKS); não confia só no cookie.
  // Falha fechada: qualquer erro (rede, JWT inválido) conta como "sem sessão".
  let claims: { sub?: unknown; aal?: unknown } | undefined;
  try {
    const { data } = await supabase.auth.getClaims();
    claims = data?.claims;
  } catch {
    claims = undefined;
  }
  return {
    resposta,
    usuarioId: typeof claims?.sub === "string" ? claims.sub : null,
    aal: claims?.aal === "aal1" || claims?.aal === "aal2" ? claims.aal : null,
  };
}
