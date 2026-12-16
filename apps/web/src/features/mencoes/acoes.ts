"use server";

import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export type Sugestao = { usuario: string; nome: string; sigo: boolean };
export type ResultadoSugestoes = { ok: true; itens: Sugestao[] } | { ok: false };

// Só repassa a consulta ao banco (que valida, limita e ordena). Nunca devolve e-mail nem id.
export async function sugerirMencoes(consulta: unknown): Promise<ResultadoSugestoes> {
  await exigirMembro({ proxima: "/publicar" });
  const q = typeof consulta === "string" ? consulta.trim().toLowerCase() : "";
  if (!/^[a-z0-9_.]{0,30}$/.test(q)) return { ok: true, itens: [] };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("sugerir_mencoes", { p_q: q });
  if (error) return { ok: false };
  const linhas = (data ?? []) as unknown as Array<{ usuario: string; nome: string; eu_sigo: boolean }>;
  return { ok: true, itens: linhas.slice(0, 8).map((l) => ({ usuario: l.usuario, nome: l.nome, sigo: l.eu_sigo })) };
}
