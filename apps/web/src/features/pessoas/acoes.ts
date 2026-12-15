"use server";

import { ehUuid } from "@/features/interacoes/cursor";
import { buscarPessoas, buscarSeguidores } from "./dados";
import type { PaginaPessoas } from "./tipos";

// Endpoints públicos: validam o formato e deixam o banco decidir (sem membro ativo, nada é devolvido).
export async function carregarMaisPessoas(q: unknown, cursor: unknown): Promise<PaginaPessoas | { erro: true }> {
  if (cursor === undefined || (q !== undefined && typeof q !== "string")) return { erro: true };
  try {
    return await buscarPessoas(typeof q === "string" ? q : "", cursor);
  } catch {
    return { erro: true };
  }
}

export async function carregarMaisSeguidores(perfilId: unknown, tipo: unknown, cursor: unknown): Promise<PaginaPessoas | { erro: true }> {
  if (!ehUuid(perfilId) || (tipo !== "seguidores" && tipo !== "seguindo") || cursor === undefined) return { erro: true };
  try {
    return await buscarSeguidores(perfilId, tipo, cursor);
  } catch {
    return { erro: true };
  }
}
