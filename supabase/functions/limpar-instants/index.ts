// Limpeza dos Instants (fatia 7), das fotos de perfil sem uso (fatia 8) e dos arquivos órfãos de posts. Chamada só pelo pg_cron/pg_net do banco, com um token gerado no Vault do próprio banco.
// verify_jwt = false de propósito: a autenticação é o token abaixo, conferido por verificar_token_limpeza (só service_role).
// A resposta nunca traz caminhos nem dados: só contagens.
import { createClient } from "npm:@supabase/supabase-js@2";

const RODADAS_MAX = 5;
const LOTE = 200;

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /i, "");
  const url = Deno.env.get("SUPABASE_URL");
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !chave || token.length < 32) return new Response(null, { status: 401 });

  const supabase = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: ok } = await supabase.rpc("verificar_token_limpeza", { p_token: token });
  if (ok !== true) return new Response(null, { status: 401 });

  let arquivos = 0;
  let marcados = 0;
  for (let rodada = 0; rodada < RODADAS_MAX; rodada++) {
    const { data, error } = await supabase.rpc("instants_para_limpar", { p_limite: LOTE });
    if (error) return new Response(JSON.stringify({ erro: "falha_listar", arquivos, marcados }), { status: 500 });
    const linhas = (data ?? []) as Array<{ id: string | null; arquivo_path: string }>;
    if (linhas.length === 0) break;

    // Só marca como limpo o que o Storage confirmou ter removido (remover caminho inexistente não dá erro).
    const { error: erroRemover } = await supabase.storage.from("instants").remove(linhas.map((l) => l.arquivo_path));
    if (erroRemover) return new Response(JSON.stringify({ erro: "falha_remover", arquivos, marcados }), { status: 500 });
    arquivos += linhas.length;

    const ids = linhas.map((l) => l.id).filter((i): i is string => !!i);
    if (ids.length > 0) {
      const { data: n, error: erroMarcar } = await supabase.rpc("instants_limpos", { p_ids: ids });
      if (erroMarcar) return new Response(JSON.stringify({ erro: "falha_marcar", arquivos, marcados }), { status: 500 });
      marcados += typeof n === "number" ? n : 0;
    }
    if (linhas.length < LOTE) break;
  }

  // Fotos de perfil que nenhum perfil usa mais (trocadas, removidas ou de contas anonimizadas), com mais de 1 h.
  let avatares = 0;
  for (let rodada = 0; rodada < RODADAS_MAX; rodada++) {
    const { data, error } = await supabase.rpc("avatares_para_limpar", { p_limite: LOTE });
    if (error) return new Response(JSON.stringify({ erro: "falha_listar_avatares", arquivos, marcados, avatares }), { status: 500 });
    const linhas = (data ?? []) as Array<{ caminho: string }>;
    if (linhas.length === 0) break;
    const { error: erroRemover } = await supabase.storage.from("avatares").remove(linhas.map((l) => l.caminho));
    if (erroRemover) return new Response(JSON.stringify({ erro: "falha_remover_avatares", arquivos, marcados, avatares }), { status: 500 });
    avatares += linhas.length;
    if (linhas.length < LOTE) break;
  }
  // Arquivos do balde "posts" que nenhuma imagem de post usa (envio abandonado ou post apagado), com mais de 1 h.
  let posts = 0;
  for (let rodada = 0; rodada < RODADAS_MAX; rodada++) {
    const { data, error } = await supabase.rpc("posts_arquivos_para_limpar", { p_limite: LOTE });
    if (error) return new Response(JSON.stringify({ erro: "falha_listar_posts", arquivos, marcados, avatares, posts }), { status: 500 });
    const linhas = (data ?? []) as Array<{ caminho: string }>;
    if (linhas.length === 0) break;
    const { error: erroRemover } = await supabase.storage.from("posts").remove(linhas.map((l) => l.caminho));
    if (erroRemover) return new Response(JSON.stringify({ erro: "falha_remover_posts", arquivos, marcados, avatares, posts }), { status: 500 });
    posts += linhas.length;
    if (linhas.length < LOTE) break;
  }
  return new Response(JSON.stringify({ arquivos, marcados, avatares, posts }), { headers: { "Content-Type": "application/json" } });
});
