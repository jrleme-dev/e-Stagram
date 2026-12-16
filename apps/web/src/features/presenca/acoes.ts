"use server";

import { ehUuid } from "@/features/interacoes/cursor";
import { criarClienteServidor } from "@/lib/supabase/servidor";

// Server Actions são endpoints públicos: validam o formato; permissão e estado são do banco (RPC).

export async function batimentoPresenca(): Promise<void> {
  const supabase = await criarClienteServidor();
  await supabase.rpc("registrar_presenca");
}

// Devolve só os ids online agora (quem ocultou a presença ou está sem batimento recente aparece offline).
export async function consultarPresencas(ids: unknown): Promise<string[]> {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || !ids.every(ehUuid)) return [];
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("presencas_online", { p_ids: ids });
  if (error || !Array.isArray(data)) return [];
  return data.filter(ehUuid);
}

export async function definirMostrarPresenca(mostrar: unknown): Promise<{ ok: boolean }> {
  if (typeof mostrar !== "boolean") return { ok: false };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_mostrar_presenca", { p_mostrar: mostrar });
  return { ok: !error };
}
