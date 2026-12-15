"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Quem pode seguir quem, e os limites, são do banco (RPC); aqui só validamos o formato e devolvemos o resultado.
export async function alternarSeguir(id: unknown, seguir: unknown): Promise<{ ok: true; seguindo: boolean } | { ok: false }> {
  if (typeof id !== "string" || !RE_UUID.test(id) || typeof seguir !== "boolean") return { ok: false };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc(seguir ? "seguir" : "deixar_de_seguir", { p_id: id });
  if (error) return { ok: false };
  return { ok: true, seguindo: seguir };
}
