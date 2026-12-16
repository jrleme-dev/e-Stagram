import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TTL_URL_FIGURINHA_S } from "./tipos";

// URLs assinadas curtas em lote (uma ida ao Storage). Falha ou arquivo ausente: a figurinha aparece sem imagem.
export async function urlsDeFigurinhas(supabase: SupabaseClient, caminhos: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>();
  const unicos = [...new Set(caminhos)].filter((c) => /^(som\/)?[0-9a-f]{64}\.(webp|ogg|webm|m4a|mp3)$/.test(c));
  if (unicos.length === 0) return mapa;
  const { data } = await supabase.storage.from("figurinhas").createSignedUrls(unicos, TTL_URL_FIGURINHA_S);
  for (const a of data ?? []) if (a.path && a.signedUrl) mapa.set(a.path, a.signedUrl);
  return mapa;
}
