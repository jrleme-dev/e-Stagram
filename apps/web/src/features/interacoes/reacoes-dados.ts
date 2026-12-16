import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ehReacao, type ResumoReacoes } from "./reacoes-tipos";

type Linha = { alvo_id: string; reacao: string; qtd: number; minha: boolean };

// Reações por post ou comentário de uma página (uma ida ao banco). Falha aqui não derruba a tela: aparece sem reações.
export async function reacoesDe(supabase: SupabaseClient, tipo: "post" | "comentario", ids: string[]): Promise<Map<string, ResumoReacoes>> {
  const mapa = new Map<string, ResumoReacoes>();
  if (ids.length === 0 || ids.length > 50) return mapa;
  const { data, error } = await supabase.rpc(tipo === "post" ? "reacoes_de_posts" : "reacoes_de_comentarios", { p_ids: ids });
  if (error) return mapa;
  for (const l of (data ?? []) as Linha[]) {
    if (!ehReacao(l.reacao) || !Number.isFinite(l.qtd)) continue;
    const atual = mapa.get(l.alvo_id) ?? { contagens: [], minha: null };
    atual.contagens.push({ codigo: l.reacao, qtd: l.qtd });
    if (l.minha) atual.minha = l.reacao;
    mapa.set(l.alvo_id, atual);
  }
  for (const r of mapa.values()) r.contagens.sort((a, b) => b.qtd - a.qtd);
  return mapa;
}
