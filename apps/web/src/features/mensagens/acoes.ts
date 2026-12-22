"use server";

import { ehUuid } from "@/features/interacoes/cursor";
import { ehMotivoDenuncia, LIMITE_DETALHE } from "@/features/governanca/tipos";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { buscarConversas, buscarMensagens } from "./dados";
import { motivoDoErro, textoMensagem, TAMANHO_PAGINA, type ConversaView, type MensagemView, type Resultado } from "./tipos";

// Server Actions são endpoints públicos: validam o formato aqui; quem pode falar com quem, limites e
// contadores são do banco (RPC). Os erros viram motivos fixos; nunca devolvemos texto interno.

const falha = (motivo: ReturnType<typeof motivoDoErro>): { ok: false; motivo: ReturnType<typeof motivoDoErro> } => ({ ok: false, motivo });
const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const RE_TEMPO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const ehIdMensagem = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;

export async function iniciarConversa(perfilId: unknown): Promise<Resultado<{ id: string }>> {
  if (!ehUuid(perfilId)) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("iniciar_conversa", { p_perfil: perfilId });
  if (error || typeof data !== "string") return falha(error ? motivoDoErro(error.message) : "rede");
  return { ok: true, id: data };
}

export async function enviarMensagem(conversa: unknown, idCliente: unknown, texto: unknown, respostaA: unknown): Promise<Resultado<{ id: number }>> {
  const t = textoMensagem(texto);
  if (!ehUuid(conversa) || !ehUuid(idCliente) || !t) return falha("invalido");
  if (respostaA !== null && respostaA !== undefined && !ehIdMensagem(respostaA)) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("enviar_mensagem", {
    p_conversa: conversa, p_id_cliente: idCliente, p_texto: t, p_resposta_a: respostaA ?? undefined,
  });
  if (error || data === null || data === undefined) return falha(error ? motivoDoErro(error.message) : "rede");
  return { ok: true, id: Number(data) };
}

/** Consulta incremental (só o novo ou alterado) ou página mais antiga. Usada pela sondagem da conversa. */
export async function sondarConversa(conversa: unknown, depois: unknown, desde: unknown): Promise<Resultado<{ itens: MensagemView[]; estado: { podeEnviar: boolean; outroLidoAte: number | null; indisponivel: boolean } | null }>> {
  if (!ehUuid(conversa)) return falha("invalido");
  if (depois !== null && depois !== undefined && !(typeof depois === "number" && Number.isSafeInteger(depois) && depois >= 0)) return falha("invalido");
  if (desde !== null && desde !== undefined && !(typeof desde === "string" && desde.length <= 40 && RE_TEMPO.test(desde))) return falha("invalido");
  const supabase = await criarClienteServidor();
  try {
    const [itens, est] = await Promise.all([
      buscarMensagens(conversa, { depois: (depois as number | null | undefined) ?? undefined, desde: (desde as string | null | undefined) ?? undefined, limite: 100 }),
      supabase.rpc("estado_conversa", { p_conversa: conversa }),
    ]);
    if (est.error) return falha(motivoDoErro(est.error.message));
    const e = ((est.data ?? []) as unknown as Array<{ pode_enviar: boolean; outro_lido_ate: number | null; outro_indisponivel: boolean }>)[0];
    return {
      ok: true, itens,
      estado: e ? { podeEnviar: e.pode_enviar, outroLidoAte: e.outro_lido_ate === null ? null : Number(e.outro_lido_ate), indisponivel: e.outro_indisponivel } : null,
    };
  } catch {
    return falha("rede");
  }
}

export async function carregarAntes(conversa: unknown, antes: unknown): Promise<Resultado<{ itens: MensagemView[]; temMais: boolean }>> {
  if (!ehUuid(conversa) || !ehIdMensagem(antes)) return falha("invalido");
  try {
    const itens = await buscarMensagens(conversa, { antes, limite: TAMANHO_PAGINA });
    return { ok: true, itens, temMais: itens.length === TAMANHO_PAGINA };
  } catch {
    return falha("rede");
  }
}

export async function marcarLida(conversa: unknown, ate: unknown): Promise<Resultado> {
  if (!ehUuid(conversa) || typeof ate !== "number" || !Number.isSafeInteger(ate) || ate < 0) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("marcar_lida", { p_conversa: conversa, p_ate: ate });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

export async function totalNaoLidas(): Promise<number> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("mensagens_nao_lidas");
  return error || typeof data !== "number" ? 0 : data;
}

export async function editarMensagem(id: unknown, texto: unknown): Promise<Resultado> {
  const t = textoMensagem(texto);
  if (!ehIdMensagem(id) || !t) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("editar_mensagem", { p_id: id, p_texto: t });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

export async function apagarMensagem(id: unknown): Promise<Resultado> {
  if (!ehIdMensagem(id)) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("apagar_mensagem", { p_id: id });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

export async function ocultarConversa(conversa: unknown): Promise<Resultado> {
  if (!ehUuid(conversa)) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("ocultar_conversa", { p_conversa: conversa });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

export async function silenciarConversa(conversa: unknown, silenciar: unknown): Promise<Resultado> {
  if (!ehUuid(conversa) || typeof silenciar !== "boolean") return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("silenciar_conversa", { p_conversa: conversa, p_silenciar: silenciar });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

export async function bloquearPerfil(id: unknown): Promise<Resultado> {
  if (!ehUuid(id)) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("bloquear", { p_id: id });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

export async function desbloquearPerfil(id: unknown): Promise<Resultado> {
  if (!ehUuid(id)) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("desbloquear", { p_id: id });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

export async function definirConfirmarLeitura(ativo: unknown): Promise<Resultado> {
  if (typeof ativo !== "boolean") return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("definir_confirmar_leitura", { p_ativo: ativo });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

export async function denunciarMensagem(id: unknown, motivo: unknown, detalhe: unknown): Promise<Resultado> {
  if (!ehIdMensagem(id) || !ehMotivoDenuncia(motivo)) return falha("invalido");
  if (detalhe !== undefined && detalhe !== null && typeof detalhe !== "string") return falha("invalido");
  const d = (detalhe ?? "").trim();
  if (Array.from(d).length > LIMITE_DETALHE || CONTROLE.test(d)) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("denunciar_mensagem", { p_mensagem: id, p_motivo: motivo, p_detalhe: d === "" ? undefined : d });
  return error ? falha(motivoDoErro(error.message)) : { ok: true };
}

/** Lista de conversas para a sondagem da tela (a pessoa só vê as próprias; o banco confere o membro ativo). */
export async function sondarLista(): Promise<ConversaView[] | null> {
  try {
    return await buscarConversas();
  } catch {
    return null;
  }
}

export type ContatoView = { id: string; usuario: string; nome: string };

/** Quem a pessoa segue e também a segue (regra do banco: ativos, sem bloqueio). Busca opcional por nome ou @usuário. */
export async function listarContatosMutuos(busca: unknown): Promise<Resultado<{ itens: ContatoView[] }>> {
  const termo = typeof busca === "string" ? busca.trim().slice(0, 80) : "";
  if (busca !== undefined && busca !== null && typeof busca !== "string") return falha("invalido");
  if (CONTROLE.test(termo)) return falha("invalido");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_contatos_mutuos", { p_busca: termo === "" ? undefined : termo, p_limite: 50 });
  if (error) return falha(motivoDoErro(error.message));
  const linhas = (data ?? []) as unknown as Array<{ perfil_id: string; usuario: string; nome: string }>;
  return { ok: true, itens: linhas.map((l) => ({ id: l.perfil_id, usuario: l.usuario, nome: l.nome })) };
}
