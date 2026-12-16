import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Quem foi marcado em cada post (só perfis ativos). Falha aqui não derruba o feed: o texto aparece sem links.
export async function mencoesDosPosts(supabase: SupabaseClient, ids: string[]): Promise<Map<string, string[]>> {
  const mapa = new Map<string, string[]>();
  if (ids.length === 0) return mapa;
  const { data, error } = await supabase.rpc("mencoes_de_posts", { p_ids: ids });
  if (error) return mapa;
  for (const l of (data ?? []) as Array<{ post_id: string; usuario: string }>) {
    mapa.set(l.post_id, [...(mapa.get(l.post_id) ?? []), l.usuario]);
  }
  return mapa;
}

// Quem foi marcado em cada comentário (só perfis ativos). Falha aqui não derruba a lista: o texto aparece sem links.
export async function mencoesDosComentarios(supabase: SupabaseClient, ids: string[]): Promise<Map<string, string[]>> {
  const mapa = new Map<string, string[]>();
  if (ids.length === 0) return mapa;
  const { data, error } = await supabase.rpc("mencoes_de_comentarios", { p_ids: ids });
  if (error) return mapa;
  for (const l of (data ?? []) as Array<{ comentario_id: string; usuario: string }>) {
    mapa.set(l.comentario_id, [...(mapa.get(l.comentario_id) ?? []), l.usuario]);
  }
  return mapa;
}
