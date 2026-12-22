import "server-only";
import { quandoRelativo } from "@/features/feed/tempo";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { DestinatarioInstant, InstantEnviado, InstantRecebido, InstantSilenciado } from "./tipos";

type LinhaRecebido = { id: string; autor_usuario: string; autor_nome: string; criado_em: string; expira_em: string };
type LinhaEnviado = { id: string; legenda: string | null; criado_em: string; expira_em: string; destinatarios: number; vistos: number; reacoes: number };
type LinhaDest = { usuario: string; nome: string; visto_em: string | null; reacao: string | null };

// A caixa nunca traz legenda nem arquivo: só quem enviou e quando. O conteúdo só sai de abrirInstant (uma vez).
export async function listarRecebidos(): Promise<InstantRecebido[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("instants_recebidos");
  if (error) throw new Error("falha_ao_carregar_instants");
  const agora = new Date();
  return ((data ?? []) as unknown as LinhaRecebido[]).map((l) => ({
    id: l.id, autorUsuario: l.autor_usuario, autorNome: l.autor_nome, quando: quandoRelativo(l.criado_em, agora), expiraEm: l.expira_em, expiraQuando: faltam(l.expira_em, agora),
  }));
}

export async function contarRecebidos(): Promise<number> {
  try {
    return (await listarRecebidos()).length;
  } catch {
    return 0;
  }
}

export async function listarEnviados(): Promise<InstantEnviado[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("instants_enviados");
  if (error) throw new Error("falha_ao_carregar_instants");
  const agora = new Date();
  const linhas = (data ?? []) as unknown as LinhaEnviado[];
  return Promise.all(
    linhas.map(async (l) => {
      const { data: d } = await supabase.rpc("instant_destinatarios_do_autor", { p_id: l.id });
      const quem: DestinatarioInstant[] = ((d ?? []) as unknown as LinhaDest[]).map((x) => ({
        usuario: x.usuario, nome: x.nome, visto: x.visto_em !== null, vistoQuando: x.visto_em ? quandoRelativo(x.visto_em, agora) : null, reacao: x.reacao,
      }));
      return {
        id: l.id, legenda: l.legenda, quando: quandoRelativo(l.criado_em, agora), expiraQuando: faltam(l.expira_em, agora),
        destinatarios: l.destinatarios, vistos: l.vistos, reacoes: l.reacoes, quem,
      };
    }),
  );
}

function faltam(iso: string, agora: Date): string {
  const min = Math.max(0, Math.floor((new Date(iso).getTime() - agora.getTime()) / 60000));
  if (min < 60) return `expira em ${min} min`;
  return `expira em ${Math.floor(min / 60)} h`;
}

export async function listarSilenciados(): Promise<InstantSilenciado[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("instants_silenciados");
  if (error) throw new Error("falha_ao_carregar_silenciados");
  return ((data ?? []) as unknown as Array<{ usuario: string; nome: string }>).map((l) => ({ usuario: l.usuario, nome: l.nome }));
}
