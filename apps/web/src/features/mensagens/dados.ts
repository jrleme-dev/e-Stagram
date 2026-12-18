import "server-only";
import { quandoRelativo } from "@/features/feed/tempo";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { ConversaView, EstadoConversaView, MensagemView } from "./tipos";

type LinhaConversa = {
  conversa_id: string; outro_id: string | null; outro_usuario: string | null; outro_nome: string | null; outro_indisponivel: boolean;
  ultima_id: number | null; ultimo_texto: string | null; ultima_removida: boolean | null; ultima_minha: boolean | null; ultima_em: string | null;
  nao_lidas: number; silenciada: boolean; pode_enviar: boolean;
};

type LinhaMensagem = {
  id: number; minha: boolean; texto: string | null; resposta_a: number | null; resposta_texto: string | null; resposta_removida: boolean | null;
  criada_em: string; editada_em: string | null; removida_em: string | null; atualizada_em: string;
};

export function paraMensagem(l: LinhaMensagem): MensagemView {
  return {
    id: Number(l.id), minha: l.minha, texto: l.texto, respostaA: l.resposta_a === null ? null : Number(l.resposta_a),
    respostaTexto: l.resposta_texto, respostaRemovida: Boolean(l.resposta_removida),
    criadaEm: l.criada_em, editadaEm: l.editada_em, removidaEm: l.removida_em, atualizadaEm: l.atualizada_em,
  };
}

export async function buscarConversas(): Promise<ConversaView[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_conversas", { p_limite: 50 });
  if (error) throw new Error("falha_ao_carregar_conversas");
  const agora = new Date();
  return ((data ?? []) as unknown as LinhaConversa[]).map((l) => ({
    id: l.conversa_id, outroId: l.outro_id, usuario: l.outro_usuario, nome: l.outro_nome, indisponivel: l.outro_indisponivel,
    ultimoTexto: l.ultimo_texto, ultimaRemovida: Boolean(l.ultima_removida), ultimaMinha: Boolean(l.ultima_minha),
    quando: l.ultima_em ? quandoRelativo(l.ultima_em, agora) : "", naoLidas: l.nao_lidas, silenciada: l.silenciada, podeEnviar: l.pode_enviar,
  }));
}

export async function buscarEstado(conversa: string): Promise<EstadoConversaView | null> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("estado_conversa", { p_conversa: conversa });
  if (error) return null;
  const l = ((data ?? []) as unknown as Array<{
    outro_id: string | null; outro_usuario: string | null; outro_nome: string | null; outro_indisponivel: boolean;
    pode_enviar: boolean; silenciada: boolean; nao_lidas: number; outro_lido_ate: number | null;
  }>)[0];
  if (!l) return null;
  return {
    outroId: l.outro_id, usuario: l.outro_usuario, nome: l.outro_nome, indisponivel: l.outro_indisponivel, podeEnviar: l.pode_enviar,
    silenciada: l.silenciada, naoLidas: l.nao_lidas, outroLidoAte: l.outro_lido_ate === null ? null : Number(l.outro_lido_ate),
  };
}

export async function buscarMensagens(conversa: string, opcoes: { antes?: number; depois?: number; desde?: string; limite: number }): Promise<MensagemView[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_mensagens", {
    p_conversa: conversa, p_antes: opcoes.antes, p_depois: opcoes.depois, p_desde: opcoes.desde, p_limite: opcoes.limite,
  });
  if (error) throw new Error("falha_ao_carregar_mensagens");
  const itens = ((data ?? []) as unknown as LinhaMensagem[]).map(paraMensagem);
  // Sem p_depois/p_desde o banco devolve da mais nova para a mais antiga; a tela quer em ordem crescente.
  return opcoes.depois === undefined && opcoes.desde === undefined ? itens.reverse() : itens;
}

export async function buscarConfiguracao(): Promise<{ confirmarLeitura: boolean; bloqueados: Array<{ id: string; usuario: string; nome: string }> }> {
  const supabase = await criarClienteServidor();
  const [conf, bloq] = await Promise.all([supabase.rpc("minha_config_mensagens"), supabase.rpc("listar_bloqueios")]);
  return {
    confirmarLeitura: conf.data !== false,
    bloqueados: ((bloq.data ?? []) as unknown as Array<{ perfil_id: string; usuario: string; nome: string }>).map((b) => ({ id: b.perfil_id, usuario: b.usuario, nome: b.nome })),
  };
}
