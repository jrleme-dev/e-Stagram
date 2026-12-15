"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { buscarNotificacoes, contarNaoLidas } from "./dados";
import type { PaginaNotificacoes } from "./tipos";

// Endpoints públicos: sem sessão de membro ativo o banco nega ou devolve vazio.
export async function naoLidas(): Promise<number> {
  return contarNaoLidas().catch(() => 0);
}

export async function marcarTodasLidas(): Promise<{ ok: boolean }> {
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("marcar_notificacoes_lidas");
  return { ok: !error };
}

export async function carregarMaisNotificacoes(cursor: unknown): Promise<PaginaNotificacoes | { erro: true }> {
  if (cursor === undefined) return { erro: true };
  try {
    return await buscarNotificacoes(cursor);
  } catch {
    return { erro: true };
  }
}
