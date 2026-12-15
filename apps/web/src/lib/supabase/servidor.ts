import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { obterEnvSupabase, opcoesCookieSessao } from "./env";

// Cliente do Supabase para Server Components, Server Actions e Route Handlers.
// Roda com a chave publicável + sessão do usuário: tudo passa pelo RLS.
export async function criarClienteServidor() {
  const { url, chave } = obterEnvSupabase();
  const jar = await cookies();
  return createServerClient(url, chave, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(lista) {
        try {
          for (const { name, value, options } of lista) jar.set(name, value, opcoesCookieSessao(options));
        } catch {
          // Chamado de um Server Component (cookies somente leitura): o proxy renova a sessão.
        }
      },
    },
  });
}
