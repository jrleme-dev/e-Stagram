// Reações (6 fixas, as mesmas dos Instants). O banco guarda o código; a tela mostra o emoji.
export { REACOES, ehReacao, emojiDaReacao, rotuloDaReacao, type CodigoReacao } from "@/features/instants/tipos";

export type ContagemReacao = { codigo: string; qtd: number };
/** Quantas pessoas reagiram de cada jeito e qual é a minha reação (null = não reagi). */
export type ResumoReacoes = { contagens: ContagemReacao[]; minha: string | null };
export const SEM_REACOES: ResumoReacoes = { contagens: [], minha: null };

/** Aplica localmente a troca de reação (otimista): tira a antiga, põe a nova, ordena do mais usado para o menos. */
export function trocarReacao(r: ResumoReacoes, nova: string | null): ResumoReacoes {
  const mapa = new Map(r.contagens.map((c) => [c.codigo, c.qtd]));
  if (r.minha) mapa.set(r.minha, (mapa.get(r.minha) ?? 1) - 1);
  if (nova) mapa.set(nova, (mapa.get(nova) ?? 0) + 1);
  const contagens = [...mapa.entries()].filter(([, q]) => q > 0).map(([codigo, qtd]) => ({ codigo, qtd })).sort((a, b) => b.qtd - a.qtd);
  return { contagens, minha: nova };
}
