import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { codificarNome, codificarTempo, decodificarNome, decodificarTempo } from "@/features/interacoes/cursor";
import { TAMANHO_BUSCA_MAX, TAMANHO_PESSOAS, type PaginaPessoas, type TipoLista } from "./tipos";

type LinhaBusca = { id: string; usuario: string; nome: string; cargo: string | null; setor: string | null; nome_ordem: string; eu_sigo: boolean };
type LinhaSeguidor = { id: string; usuario: string; nome: string; cargo: string | null; setor: string | null; criado_em: string; eu_sigo: boolean; eh_eu: boolean };

const detalhe = (cargo: string | null, setor: string | null) => [cargo, setor].filter(Boolean).join(" · ") || undefined;

// A busca é por nome ou @usuário entre os membros ativos (nunca por e-mail). Curinga e tamanho são tratados no banco;
// aqui só aparamos o texto para não gastar uma ida ao banco com algo que ele cortaria.
export function normalizarBusca(q: unknown): string {
  return typeof q === "string" ? q.trim().slice(0, TAMANHO_BUSCA_MAX) : "";
}

export async function buscarPessoas(q: string, cursorBruto?: unknown): Promise<PaginaPessoas> {
  const cursor = cursorBruto === undefined ? null : decodificarNome(cursorBruto);
  if (cursorBruto !== undefined && !cursor) throw new Error("cursor_invalido");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("buscar_pessoas", {
    p_q: normalizarBusca(q) || undefined,
    p_cursor_nome: cursor?.nome,
    p_cursor_id: cursor?.id,
    p_limite: TAMANHO_PESSOAS + 1,
  });
  if (error) throw new Error("falha_ao_buscar_pessoas");
  const linhas = (data ?? []) as unknown as LinhaBusca[];
  const pagina = linhas.slice(0, TAMANHO_PESSOAS);
  const ultimo = pagina[pagina.length - 1];
  return {
    pessoas: pagina.map((l) => ({ id: l.id, usuario: l.usuario, nome: l.nome, detalhe: detalhe(l.cargo, l.setor), euSigo: l.eu_sigo, ehEu: false })),
    proximo: linhas.length > TAMANHO_PESSOAS && ultimo ? codificarNome({ nome: ultimo.nome_ordem, id: ultimo.id }) : null,
  };
}

export async function buscarSeguidores(perfilId: string, tipo: TipoLista, cursorBruto?: unknown): Promise<PaginaPessoas> {
  const cursor = cursorBruto === undefined ? null : decodificarTempo(cursorBruto);
  if (cursorBruto !== undefined && !cursor) throw new Error("cursor_invalido");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_seguidores", {
    p_perfil: perfilId,
    p_tipo: tipo,
    p_cursor_em: cursor?.criadoEm,
    p_cursor_id: cursor?.id,
    p_limite: TAMANHO_PESSOAS + 1,
  });
  if (error) throw new Error("falha_ao_listar_seguidores");
  const linhas = (data ?? []) as unknown as LinhaSeguidor[];
  const pagina = linhas.slice(0, TAMANHO_PESSOAS);
  const ultimo = pagina[pagina.length - 1];
  return {
    pessoas: pagina.map((l) => ({ id: l.id, usuario: l.usuario, nome: l.nome, detalhe: detalhe(l.cargo, l.setor), euSigo: l.eu_sigo, ehEu: l.eh_eu })),
    proximo: linhas.length > TAMANHO_PESSOAS && ultimo ? codificarTempo({ criadoEm: ultimo.criado_em, id: ultimo.id }) : null,
  };
}
