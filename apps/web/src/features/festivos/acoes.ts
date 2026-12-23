"use server";

import { lerExcecoes, SEM_EXCECOES, type Excecoes } from "@/lib/festivos";
import { criarClienteServidor } from "@/lib/supabase/servidor";

/**
 * Exceções dos temas festivos (datas desligadas e extras da Administração). Só membro ativo lê (o banco confere);
 * qualquer falha (função ausente, sem sessão) devolve "sem exceções", e vale o calendário do código.
 */
export async function buscarExcecoesFestivas(): Promise<Excecoes> {
  try {
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("festivo_excecoes");
    if (error) return SEM_EXCECOES;
    return lerExcecoes(data);
  } catch {
    return SEM_EXCECOES;
  }
}
