import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { codificarNome, codificarTempo, decodificarNome, decodificarTempo } from "@/features/interacoes/cursor";
import type { DenunciaAdmin, MembroAdmin, PedidoSenha, RegistroAuditoria } from "./tipos";

export const TAMANHO_ADMIN = 20;
export const TAMANHO_AUDITORIA = 50;

// Todas as leituras passam pelo banco: as funções admin_* exigem administrador com 2FA; sem isso devolvem erro.

export async function listarDenuncias(status: "aberta" | "procedente" | "improcedente", cursor: unknown): Promise<{ linhas: DenunciaAdmin[]; proximo: string | null }> {
  const c = cursor === undefined ? null : decodificarTempo(cursor);
  if (cursor !== undefined && !c) return { linhas: [], proximo: null };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_listar_denuncias", {
    p_status: status,
    p_cursor_em: c?.criadoEm,
    p_cursor_id: c?.id,
    p_limite: TAMANHO_ADMIN + 1,
  });
  if (error) throw new Error("falha_listar_denuncias");
  const todas = (data ?? []) as DenunciaAdmin[];
  const linhas = todas.slice(0, TAMANHO_ADMIN);
  const ultima = linhas[linhas.length - 1];
  return { linhas, proximo: todas.length > TAMANHO_ADMIN && ultima ? codificarTempo({ criadoEm: ultima.criada_em, id: ultima.id }) : null };
}

export async function listarMembros(q: string, cursor: unknown): Promise<{ linhas: MembroAdmin[]; proximo: string | null }> {
  const c = cursor === undefined ? null : decodificarNome(cursor);
  if (cursor !== undefined && !c) return { linhas: [], proximo: null };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_listar_membros", {
    p_q: q,
    p_cursor_nome: c?.nome,
    p_cursor_id: c?.id,
    p_limite: TAMANHO_ADMIN + 1,
  });
  if (error) throw new Error("falha_listar_membros");
  const todas = (data ?? []) as MembroAdmin[];
  const linhas = todas.slice(0, TAMANHO_ADMIN);
  const ultima = linhas[linhas.length - 1];
  return { linhas, proximo: todas.length > TAMANHO_ADMIN && ultima ? codificarNome({ nome: ultima.nome_ordem, id: ultima.id }) : null };
}

export type LinhaAuditoria = RegistroAuditoria & { ator_usuario: string | null };

// Auditoria: leitura direta (RLS: só admin com 2FA lê). Paginação por id decrescente.
export async function listarAuditoria(antes: number | null): Promise<{ linhas: LinhaAuditoria[]; proximo: number | null }> {
  const supabase = await criarClienteServidor();
  let q = supabase
    .from("log_auditoria")
    .select("id, ator, acao, alvo_tipo, alvo_id, motivo, criado_em")
    .order("id", { ascending: false })
    .limit(TAMANHO_AUDITORIA + 1);
  if (antes !== null) q = q.lt("id", antes);
  const { data, error } = await q;
  if (error) throw new Error("falha_listar_auditoria");
  const todas = (data ?? []) as RegistroAuditoria[];
  const registros = todas.slice(0, TAMANHO_AUDITORIA);

  // Nome do autor da ação, quando ainda existe e está ativo (quem já saiu aparece como "—").
  const atores = [...new Set(registros.map((r) => r.ator).filter((v): v is string => v !== null))];
  const nomes = new Map<string, string>();
  if (atores.length > 0) {
    const { data: perfis } = await supabase.from("perfil").select("id, usuario").in("id", atores);
    for (const p of perfis ?? []) nomes.set(p.id, p.usuario);
  }
  const ultimo = registros[registros.length - 1];
  return {
    linhas: registros.map((r) => ({ ...r, ator_usuario: r.ator ? (nomes.get(r.ator) ?? null) : null })),
    proximo: todas.length > TAMANHO_AUDITORIA && ultimo ? ultimo.id : null,
  };
}

export async function contarDenunciasAbertas(): Promise<number> {
  const supabase = await criarClienteServidor();
  const { count } = await supabase.from("denuncia").select("id", { count: "exact", head: true }).eq("status", "aberta");
  return count ?? 0;
}

// Fila de pedidos de troca de senha em aberto (só admin com 2FA; o banco confere).
export async function listarPedidosSenha(): Promise<PedidoSenha[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_pedidos_senha");
  if (error) throw new Error("falha_listar_pedidos_senha");
  return (data ?? []) as PedidoSenha[];
}
