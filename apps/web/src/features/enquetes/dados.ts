import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lerEnquete, type EnqueteView } from "./tipos";

// Enquetes de uma página de posts (uma ida ao banco). Falha aqui não derruba a tela: os posts aparecem sem enquete.
export async function enquetesDosPosts(supabase: SupabaseClient, ids: string[]): Promise<Map<string, EnqueteView>> {
  const mapa = new Map<string, EnqueteView>();
  if (ids.length === 0 || ids.length > 50) return mapa;
  const { data, error } = await supabase.rpc("enquetes_dos_posts", { p_ids: ids });
  if (error) return mapa;
  for (const l of (data ?? []) as Array<{ post_id: string; enquete: unknown }>) {
    const e = lerEnquete(l.enquete);
    if (e && typeof l.post_id === "string") mapa.set(l.post_id, e);
  }
  return mapa;
}
