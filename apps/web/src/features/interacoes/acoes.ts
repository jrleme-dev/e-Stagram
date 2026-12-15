"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ehUuid } from "./cursor";
import { buscarComentarios } from "./dados";
import type { PaginaComentarios } from "./tipos";

// Server Actions são endpoints públicos: validam o formato aqui; permissão, limite e contador são do banco (RPC).
// Os erros do banco viram códigos curtos; nunca devolvemos mensagem interna.

export type ResultadoCurtir = { ok: true; total: number } | { ok: false; motivo: "limite" | "indisponivel" };

function motivoCurtir(msg: string): "limite" | "indisponivel" {
  return msg.includes("limite_acoes") ? "limite" : "indisponivel";
}

export async function alternarCurtida(postId: unknown, curtir: unknown): Promise<ResultadoCurtir> {
  if (!ehUuid(postId) || typeof curtir !== "boolean") return { ok: false, motivo: "indisponivel" };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc(curtir ? "curtir" : "descurtir", { p_post: postId });
  if (error) return { ok: false, motivo: motivoCurtir(error.message) };
  return { ok: true, total: typeof data === "number" ? data : 0 };
}

export type ResultadoComentar =
  | { ok: true }
  | { ok: false; motivo: "vazio" | "invalido" | "limite" | "indisponivel" };

export async function enviarComentario(id: unknown, postId: unknown, texto: unknown): Promise<ResultadoComentar> {
  if (!ehUuid(id) || !ehUuid(postId) || typeof texto !== "string") return { ok: false, motivo: "invalido" };
  if (texto.length > 4000) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("comentar", { p_id: id, p_post_id: postId, p_texto: texto });
  if (!error) return { ok: true };
  const m = error.message;
  // Reenvio com o mesmo id (clique duplo, rede lenta): o primeiro já valeu.
  if (error.code === "23505") return { ok: true };
  if (m.includes("comentario_vazio")) return { ok: false, motivo: "vazio" };
  if (m.includes("texto_invalido") || m.includes("comentario_invalido")) return { ok: false, motivo: "invalido" };
  if (m.includes("limite_comentarios")) return { ok: false, motivo: "limite" };
  return { ok: false, motivo: "indisponivel" };
}

export async function excluirComentario(id: unknown): Promise<{ ok: boolean }> {
  if (!ehUuid(id)) return { ok: false };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("remover_comentario", { p_id: id });
  return { ok: !error };
}

export async function carregarMaisComentarios(postId: unknown, cursor: unknown): Promise<PaginaComentarios | { erro: true }> {
  if (!ehUuid(postId) || cursor === undefined) return { erro: true };
  try {
    return await buscarComentarios(postId, cursor);
  } catch {
    return { erro: true };
  }
}
