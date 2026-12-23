"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ehUuid, lerBoletim, type Boletim } from "./boletim";

/** Boletim mais novo ainda não lido por quem está logada, já filtrado pelo banco conforme o papel. Qualquer falha = sem boletim. */
export async function buscarBoletim(): Promise<Boletim | null> {
  try {
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("boletim_pendente");
    if (error) return null;
    return lerBoletim(data);
  } catch {
    return null;
  }
}

/** Marca como lido (o banco marca também os mais antigos). Só confere o formato; quem decide é o banco. */
export async function marcarBoletimLido(id: unknown): Promise<{ ok: boolean }> {
  if (!ehUuid(id)) return { ok: false };
  try {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("boletim_marcar_lido", { p_id: id });
    return { ok: !error };
  } catch {
    return { ok: false };
  }
}
