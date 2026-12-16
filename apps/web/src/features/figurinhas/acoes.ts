"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { codificarTempo, decodificarTempo } from "@/features/interacoes/cursor";
import { processarFigurinha } from "./processar";
import { TAMANHO_FIGURINHAS, type FigurinhaView, type PaginaFigurinhas } from "./tipos";
import { urlsDeFigurinhas } from "./urls";

// Server Actions são endpoints públicos: validam aqui; permissão, limites (30 por pessoa, 20 por dia) e dedupe são do banco.
export type ResultadoCriar =
  | { ok: true; figurinha: FigurinhaView; reaproveitada: boolean }
  | { ok: false; motivo: "arquivo" | "limite" | "indisponivel" };

export async function criarFigurinha(form: FormData): Promise<ResultadoCriar> {
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) return { ok: false, motivo: "arquivo" };
  const p = await processarFigurinha(Buffer.from(await arquivo.arrayBuffer()));
  if (!p) return { ok: false, motivo: "arquivo" };

  const supabase = await criarClienteServidor();
  const caminho = `${p.hash}.webp`;
  // Figurinha igual já existe na biblioteca comum? Reutiliza, sem enviar o arquivo de novo.
  const existente = await supabase.rpc("figurinha_por_hash", { p_hash: p.hash });
  if (existente.error) return { ok: false, motivo: existente.error.message.includes("figurinha_indisponivel") ? "arquivo" : "indisponivel" };
  let id = existente.data as string | null;
  const reaproveitada = id !== null;
  if (!id) {
    const up = await supabase.storage.from("figurinhas").upload(caminho, p.dados, { contentType: "image/webp", upsert: false });
    // Outra pessoa pode ter enviado o mesmo arquivo um instante antes: o conteúdo é o mesmo, segue para o registro.
    if (up.error && !/exist|duplicate|409/i.test(`${up.error.message}${(up.error as { statusCode?: string }).statusCode ?? ""}`)) {
      return { ok: false, motivo: "indisponivel" };
    }
    const reg = await supabase.rpc("registrar_figurinha", { p_hash: p.hash, p_animada: p.animada });
    if (reg.error) {
      if (!up.error) await supabase.storage.from("figurinhas").remove([caminho]);
      return { ok: false, motivo: reg.error.message.includes("limite_figurinhas") ? "limite" : reg.error.message.includes("figurinha_invalida") ? "arquivo" : "indisponivel" };
    }
    id = reg.data as string;
  }
  const urls = await urlsDeFigurinhas(supabase, [caminho]);
  return { ok: true, reaproveitada, figurinha: { id, url: urls.get(caminho), animada: p.animada, minha: true } };
}

export async function listarFigurinhas(minhas: unknown, cursorBruto?: unknown): Promise<PaginaFigurinhas | { erro: true }> {
  if (typeof minhas !== "boolean") return { erro: true };
  const cursor = cursorBruto === undefined ? null : decodificarTempo(cursorBruto);
  if (cursorBruto !== undefined && !cursor) return { erro: true };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_figurinhas", {
    p_minhas: minhas, p_cursor_em: cursor?.criadoEm, p_cursor_id: cursor?.id, p_limite: TAMANHO_FIGURINHAS + 1,
  });
  if (error) return { erro: true };
  const linhas = (data ?? []) as Array<{ id: string; path: string; animada: boolean; minha: boolean; criado_em: string }>;
  const pagina = linhas.slice(0, TAMANHO_FIGURINHAS);
  const urls = await urlsDeFigurinhas(supabase, pagina.map((l) => l.path));
  const ultimo = pagina[pagina.length - 1];
  return {
    itens: pagina.map((l) => ({ id: l.id, url: urls.get(l.path), animada: l.animada, minha: l.minha })),
    proximo: linhas.length > TAMANHO_FIGURINHAS && ultimo ? codificarTempo({ criadoEm: ultimo.criado_em, id: ultimo.id }) : null,
  };
}
