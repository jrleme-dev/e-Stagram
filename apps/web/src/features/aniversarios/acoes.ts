"use server";

import { revalidatePath } from "next/cache";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ERROS_ANIVERSARIO, lerData, type DataAniversario } from "./tipos";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type ResultadoAniversario = { ok: true; data: DataAniversario | null; cartao: boolean } | { ok: false; erro: string };

function erroDoBanco(mensagem: string): string {
  const chave = Object.keys(ERROS_ANIVERSARIO).find((k) => mensagem.includes(k));
  return chave ? ERROS_ANIVERSARIO[chave]! : "Não foi possível salvar agora. Tente de novo.";
}

// Server Actions são endpoints públicos: o formato é conferido aqui; o limite (3 mudanças em 30 dias), o cartão do dia e quem
// pode ver a data são do banco. Erros viram frases fixas, nunca a mensagem interna.
export async function salvarAniversario(mes: unknown, dia: unknown): Promise<ResultadoAniversario> {
  await exigirMembro();
  const data = lerData(mes, dia);
  if (!data) return { ok: false, erro: ERROS_ANIVERSARIO.aniversario_invalido! };
  const supabase = await criarClienteServidor();
  const { data: r, error } = await supabase.rpc("aniversario_definir", { p_mes: data.mes, p_dia: data.dia });
  if (error) return { ok: false, erro: erroDoBanco(error.message) };
  revalidatePath("/", "layout");
  const cartao = Boolean(r && typeof r === "object" && (r as { cartao?: unknown }).cartao === true);
  return { ok: true, data, cartao };
}

export async function removerAniversario(): Promise<ResultadoAniversario> {
  await exigirMembro();
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("aniversario_remover");
  if (error) return { ok: false, erro: erroDoBanco(error.message) };
  revalidatePath("/", "layout");
  return { ok: true, data: null, cartao: false };
}

/** Registra que a animação do cartão já tocou para quem está logada (vale também no Android). Falha em silêncio: é só um aviso. */
export async function marcarCartaoVisto(postId: unknown): Promise<{ ok: boolean }> {
  if (typeof postId !== "string" || !RE_UUID.test(postId)) return { ok: false };
  try {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aniversario_marcar_visto", { p_post: postId });
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}

/** A pessoa esconde o próprio cartão (para todos). */
export async function ocultarCartao(postId: unknown): Promise<{ ok: boolean }> {
  if (typeof postId !== "string" || !RE_UUID.test(postId)) return { ok: false };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("aniversario_ocultar_cartao", { p_post: postId });
  if (error) return { ok: false };
  revalidatePath("/", "layout");
  return { ok: true };
}
