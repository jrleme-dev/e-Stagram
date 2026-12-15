"use server";

import { cookies } from "next/headers";
import { decodificarCursor } from "./cursor";
import { buscarPagina } from "./dados";
import { abaValida, COOKIE_ABA, type PaginaFeed } from "./tipos";
import { criarClienteServidor } from "@/lib/supabase/servidor";

// Estas ações são endpoints públicos: validam a entrada aqui e deixam a RLS decidir o acesso
// (sem sessão de membro ativo o banco devolve vazio). Não recebem nem devolvem nada além do feed.

export async function carregarMais(aba: unknown, cursor: unknown): Promise<PaginaFeed | { erro: true }> {
  const c = decodificarCursor(cursor);
  if (!abaValida(aba) || !c) return { erro: true };
  try {
    return await buscarPagina({ aba, cursor: c });
  } catch {
    return { erro: true };
  }
}

export async function contarNovos(aba: unknown, desde: unknown): Promise<number> {
  if (!abaValida(aba) || typeof desde !== "string" || desde.length > 40) return 0;
  const t = new Date(desde);
  if (Number.isNaN(t.getTime())) return 0;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("posts_novos", { p_aba: aba, p_desde: t.toISOString() });
  if (error || typeof data !== "number") return 0;
  return data;
}

export async function lembrarAba(aba: unknown): Promise<void> {
  if (!abaValida(aba)) return;
  (await cookies()).set(COOKIE_ABA, aba, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
