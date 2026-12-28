"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { aniversarioDoPerfil } from "@/features/aniversarios/dados";
import { ehUuid, lerBoletim, temItemAniversario, type Boletim } from "./boletim";

/** Boletim mais novo ainda não lido por quem está logada, já filtrado pelo banco conforme o papel. Qualquer falha = sem boletim. */
export async function buscarBoletim(): Promise<Boletim | null> {
  try {
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("boletim_pendente");
    if (error) return null;
    const b = lerBoletim(data);
    if (!b || !temItemAniversario(b)) return b;
    // Só pergunta a data de quem ainda não informou; fechar o popup conta como lido e a pergunta não volta.
    const { data: claims } = await supabase.auth.getClaims();
    const uid = claims?.claims?.sub;
    const ja = typeof uid === "string" ? await aniversarioDoPerfil(supabase, uid) : null;
    return { ...b, pedeAniversario: !ja };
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
