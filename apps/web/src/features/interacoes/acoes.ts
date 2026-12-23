"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ehUuid } from "./cursor";
import { buscarComentarios, buscarRespostas } from "./dados";
import type { PaginaComentarios } from "./tipos";
import { ehReacao } from "./reacoes-tipos";
import { mencoesDosComentarios } from "@/features/mencoes/dados";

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
  | { ok: true; mencionados?: string[] }
  | { ok: false; motivo: "vazio" | "invalido" | "limite" | "sumiu" | "figurinha" | "limiteFigurinha" | "mencoesExcesso" | "limiteMencoes" | "indisponivel" };

// `respostaA` (opcional): id do comentário respondido; o banco confere post, estado e autor e anexa à raiz.
export async function enviarComentario(id: unknown, postId: unknown, texto: unknown, respostaA?: unknown, figurinhaId?: unknown): Promise<ResultadoComentar> {
  if (!ehUuid(id) || !ehUuid(postId) || typeof texto !== "string") return { ok: false, motivo: "invalido" };
  if (respostaA !== undefined && !ehUuid(respostaA)) return { ok: false, motivo: "invalido" };
  if (figurinhaId !== undefined && !ehUuid(figurinhaId)) return { ok: false, motivo: "invalido" };
  if (texto.length > 4000) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("comentar", {
    p_id: id, p_post_id: postId, p_texto: texto,
    ...(respostaA !== undefined ? { p_resposta_a: respostaA } : {}),
    ...(figurinhaId !== undefined ? { p_figurinha_id: figurinhaId } : {}),
  });
  // Reenvio com o mesmo id (clique duplo, rede lenta): o primeiro já valeu.
  if (!error || error.code === "23505") {
    // Quem o banco confirmou como marcado: o cliente precisa disso para desenhar o link logo após enviar (sem recarregar).
    const mencionados = (await mencoesDosComentarios(supabase, [id])).get(id);
    return { ok: true, mencionados };
  }
  const m = error.message;
  if (m.includes("comentario_vazio")) return { ok: false, motivo: "vazio" };
  if (m.includes("texto_invalido") || m.includes("comentario_invalido")) return { ok: false, motivo: "invalido" };
  if (m.includes("limite_comentarios")) return { ok: false, motivo: "limite" };
  if (m.includes("limite_figurinhas")) return { ok: false, motivo: "limiteFigurinha" };
  if (m.includes("mencoes_excesso")) return { ok: false, motivo: "mencoesExcesso" };
  if (m.includes("limite_mencoes") || m.includes("limite_todos")) return { ok: false, motivo: "limiteMencoes" };
  if (m.includes("figurinha_nao_encontrada")) return { ok: false, motivo: "figurinha" };
  if (m.includes("comentario_nao_encontrado")) return { ok: false, motivo: "sumiu" };
  return { ok: false, motivo: "indisponivel" };
}

export type ResultadoEditar =
  | { ok: true; texto: string; mencionados?: string[] }
  | { ok: false; motivo: "vazio" | "invalido" | "limite" | "expirou" | "sumiu" | "mencoesExcesso" | "limiteMencoes" | "indisponivel" };

// Só o autor edita, nos primeiros 30 minutos: quem decide é o banco (`editar_comentario`); aqui só validamos o formato.
export async function editarComentario(id: unknown, texto: unknown): Promise<ResultadoEditar> {
  if (!ehUuid(id) || typeof texto !== "string" || texto.length > 4000) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("editar_comentario", { p_id: id, p_texto: texto });
  if (error) {
    const m = error.message;
    if (m.includes("comentario_vazio")) return { ok: false, motivo: "vazio" };
    if (m.includes("texto_invalido")) return { ok: false, motivo: "invalido" };
    if (m.includes("limite_comentarios")) return { ok: false, motivo: "limite" };
    if (m.includes("janela_expirada")) return { ok: false, motivo: "expirou" };
    if (m.includes("comentario_nao_encontrado")) return { ok: false, motivo: "sumiu" };
    if (m.includes("mencoes_excesso")) return { ok: false, motivo: "mencoesExcesso" };
    if (m.includes("limite_mencoes") || m.includes("limite_todos")) return { ok: false, motivo: "limiteMencoes" };
    return { ok: false, motivo: "indisponivel" };
  }
  // O texto gravado (já normalizado pelo banco) e quem ficou marcado: o cliente desenha o resultado sem recarregar.
  const { data } = await supabase.from("comentario").select("texto").eq("id", id).maybeSingle();
  const gravado = typeof data?.texto === "string" ? data.texto : texto.replace(/\r\n?/g, "\n").trim();
  const mencionados = (await mencoesDosComentarios(supabase, [id])).get(id);
  return { ok: true, texto: gravado, mencionados };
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

export async function carregarRespostas(comentarioId: unknown, cursor?: unknown): Promise<PaginaComentarios | { erro: true }> {
  if (!ehUuid(comentarioId)) return { erro: true };
  try {
    return await buscarRespostas(comentarioId, cursor);
  } catch {
    return { erro: true };
  }
}

// Reagir (ou, com `codigo` null, tirar a reação) a um post ou comentário. Código validado aqui e de novo no banco.
export type ResultadoReacao = { ok: true; total?: number } | { ok: false; motivo: "limite" | "indisponivel" };

export async function definirReacao(tipo: unknown, alvo: unknown, codigo: unknown): Promise<ResultadoReacao> {
  if ((tipo !== "post" && tipo !== "comentario") || !ehUuid(alvo)) return { ok: false, motivo: "indisponivel" };
  if (codigo !== null && !ehReacao(codigo)) return { ok: false, motivo: "indisponivel" };
  const supabase = await criarClienteServidor();
  let erro: { message: string } | null;
  let total: number | undefined;
  if (tipo === "post") {
    const r = codigo === null ? await supabase.rpc("descurtir", { p_post: alvo }) : await supabase.rpc("reagir_post", { p_post: alvo, p_reacao: codigo });
    erro = r.error;
    total = typeof r.data === "number" ? r.data : undefined;
  } else {
    const r = codigo === null
      ? await supabase.rpc("remover_reacao_comentario", { p_id: alvo })
      : await supabase.rpc("reagir_comentario", { p_id: alvo, p_reacao: codigo });
    erro = r.error;
  }
  if (erro) return { ok: false, motivo: motivoCurtir(erro.message) };
  return { ok: true, total };
}

export type PessoaReacao = { perfilId: string; usuario: string; nome: string; reacao: string; eu: boolean };
export type ResultadoQuemReagiu = { ok: true; pessoas: PessoaReacao[] } | { ok: false };

// Quem reagiu (até 100, mais recentes primeiro). Permissão e visibilidade são do banco; o formato é validado aqui.
export async function quemReagiu(tipo: unknown, alvo: unknown): Promise<ResultadoQuemReagiu> {
  if ((tipo !== "post" && tipo !== "comentario") || !ehUuid(alvo)) return { ok: false };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("quem_reagiu", { p_tipo: tipo, p_id: alvo, p_limite: 100 });
  if (error || !Array.isArray(data)) return { ok: false };
  const pessoas: PessoaReacao[] = [];
  for (const l of data as Array<{ perfil_id: string; usuario: string; nome: string; reacao: string; eu: boolean }>) {
    if (!ehUuid(l.perfil_id) || !ehReacao(l.reacao)) continue;
    pessoas.push({ perfilId: l.perfil_id, usuario: l.usuario, nome: l.nome, reacao: l.reacao, eu: l.eu === true });
  }
  return { ok: true, pessoas };
}
