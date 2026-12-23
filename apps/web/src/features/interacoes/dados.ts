import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { quandoAbsoluto, quandoRelativo } from "@/features/feed/tempo";
import { urlsDeFigurinhas } from "@/features/figurinhas/urls";
import { mencoesDosComentarios } from "@/features/mencoes/dados";
import { reacoesDe } from "./reacoes-dados";
import { codificarTempo, decodificarTempo } from "./cursor";
import { TAMANHO_COMENTARIOS, type ComentarioView, type PaginaComentarios } from "./tipos";

type LinhaComentario = { id: string; texto: string; criado_em: string; autor_id: string; autor_usuario: string; autor_nome: string; eh_meu: boolean; respostas?: number; figurinha_id?: string | null; figurinha_path?: string | null; figurinha_animada?: boolean | null; figurinha_som_path?: string | null; editado_em?: string | null };

// Ordem cronológica (mais antigo primeiro); pede uma linha a mais para saber se há próxima página.
export async function buscarComentarios(postId: string, cursorBruto?: unknown): Promise<PaginaComentarios> {
  const cursor = cursorBruto === undefined ? null : decodificarTempo(cursorBruto);
  if (cursorBruto !== undefined && !cursor) throw new Error("cursor_invalido");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_comentarios", {
    p_post_id: postId,
    p_cursor_em: cursor?.criadoEm,
    p_cursor_id: cursor?.id,
    p_limite: TAMANHO_COMENTARIOS + 1,
  });
  if (error) throw new Error("falha_ao_carregar_comentarios");
  return montarPagina((data ?? []) as unknown as LinhaComentario[], supabase);
}

async function montarPagina(linhas: LinhaComentario[], supabase: Awaited<ReturnType<typeof criarClienteServidor>>): Promise<PaginaComentarios> {
  const pagina = linhas.slice(0, TAMANHO_COMENTARIOS);
  const agora = new Date();
  const [reacoes, urls, mencoes] = await Promise.all([
    reacoesDe(supabase, "comentario", pagina.map((l) => l.id)),
    urlsDeFigurinhas(supabase, pagina.flatMap((l) => [l.figurinha_path, l.figurinha_som_path].filter((x): x is string => !!x))),
    mencoesDosComentarios(supabase, pagina.map((l) => l.id)),
  ]);
  const comentarios: ComentarioView[] = pagina.map((l) => ({
    id: l.id,
    texto: l.texto,
    autor: { nome: l.autor_nome, usuario: l.autor_usuario },
    quando: quandoRelativo(l.criado_em, agora),
    quandoAbsoluto: quandoAbsoluto(l.criado_em),
    criadoEm: l.criado_em,
    editado: !!l.editado_em,
    meu: l.eh_meu,
    respostas: l.respostas ?? 0,
    reacoes: reacoes.get(l.id),
    mencionados: mencoes.get(l.id),
    figurinha: l.figurinha_id ? { id: l.figurinha_id, url: l.figurinha_path ? urls.get(l.figurinha_path) : undefined, animada: l.figurinha_animada ?? false, somUrl: l.figurinha_som_path ? urls.get(l.figurinha_som_path) : undefined } : undefined,
  }));
  const ultimo = pagina[pagina.length - 1];
  const proximo = linhas.length > TAMANHO_COMENTARIOS && ultimo ? codificarTempo({ criadoEm: ultimo.criado_em, id: ultimo.id }) : null;
  return { comentarios, proximo };
}

// Respostas de um comentário (um nível), também em ordem cronológica e com cursor.
export async function buscarRespostas(comentarioId: string, cursorBruto?: unknown): Promise<PaginaComentarios> {
  const cursor = cursorBruto === undefined ? null : decodificarTempo(cursorBruto);
  if (cursorBruto !== undefined && !cursor) throw new Error("cursor_invalido");
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("listar_respostas", {
    p_comentario_id: comentarioId,
    p_cursor_em: cursor?.criadoEm,
    p_cursor_id: cursor?.id,
    p_limite: TAMANHO_COMENTARIOS + 1,
  });
  if (error) throw new Error("falha_ao_carregar_respostas");
  return montarPagina((data ?? []) as unknown as LinhaComentario[], supabase);
}
