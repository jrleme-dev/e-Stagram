import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { mencoesDosPosts } from "@/features/mencoes/dados";
import { enquetesDosPosts } from "@/features/enquetes/dados";
import { reacoesDe } from "@/features/interacoes/reacoes-dados";
import { parseAvisoAgenda } from "@/features/agenda/aviso";
import { parseEventoNoFeed } from "@/features/eventos/tipos";
import { lerCartaoAniversario } from "@/features/aniversarios/tipos";
import { idTemaOuNulo } from "@/features/temas/catalogo";
import { codificarCursor, type Cursor } from "./cursor";
import { quandoAbsoluto, quandoRelativo } from "./tempo";
import { JANELA_EDICAO_MS, type PaginaFeed, type PostView } from "./tipos";

export const TAMANHO_PAGINA = 20;
const TTL_URL_ASSINADA_S = 3600;

type Consulta =
  | { aba: "seguindo" | "geral"; cursor?: Cursor | null }
  | { aba: "perfil"; autor: string; cursor?: Cursor | null }
  | { aba: "detalhe"; postId: string };

type LinhaFeed = {
  id: string;
  texto: string;
  criado_em: string;
  editado_em: string | null;
  autor_id: string;
  autor_usuario: string;
  autor_nome: string;
  autor_cargo: string | null;
  autor_setor: string | null;
  imagens: Array<{ path: string; largura: number; altura: number; alt: string | null }>;
  eh_meu: boolean;
  curtidas: number;
  comentarios: number;
  eu_curti: boolean;
  evento?: unknown;
  agenda?: unknown;
  tema?: string | null;
  aniversario?: unknown;
};

// Busca uma página do feed. A RLS e a função do banco decidem o que a pessoa pode ver; aqui só montamos a tela.
// Pede uma linha a mais que a página para saber se há próxima, sem contar o total.
export async function buscarPagina(consulta: Consulta): Promise<PaginaFeed> {
  const supabase = await criarClienteServidor();
  const cursor = "cursor" in consulta ? consulta.cursor : null;
  const { data, error } = await supabase.rpc("feed_posts", {
    p_aba: consulta.aba,
    p_autor: "autor" in consulta ? consulta.autor : undefined,
    p_post_id: "postId" in consulta ? consulta.postId : undefined,
    p_cursor_em: cursor?.criadoEm,
    p_cursor_id: cursor?.id,
    p_limite: TAMANHO_PAGINA + 1,
  });
  if (error) throw new Error("falha_ao_carregar_feed");

  const linhas = (data ?? []) as unknown as LinhaFeed[];
  const pagina = linhas.slice(0, TAMANHO_PAGINA);
  const temMais = linhas.length > TAMANHO_PAGINA;

  // URLs assinadas em lote (uma ida ao Storage por página), curtas, só para imagens de posts visíveis.
  const caminhos = pagina.flatMap((l) => l.imagens.map((i) => i.path));
  const urls = new Map<string, string>();
  if (caminhos.length > 0) {
    const { data: assinadas } = await supabase.storage.from("posts").createSignedUrls(caminhos, TTL_URL_ASSINADA_S);
    for (const a of assinadas ?? []) if (a.path && a.signedUrl) urls.set(a.path, a.signedUrl);
  }

  const ids = pagina.map((l) => l.id);
  const [mencionadosPorPost, reacoesPorPost, enquetesPorPost] = await Promise.all([
    mencoesDosPosts(supabase, ids),
    reacoesDe(supabase, "post", ids),
    enquetesDosPosts(supabase, ids),
  ]);
  const agora = new Date();
  const posts: PostView[] = pagina.map((l) => ({
    id: l.id,
    autor: { id: l.autor_id, nome: l.autor_nome, usuario: l.autor_usuario, cargo: l.autor_cargo ?? undefined },
    texto: l.texto,
    mencionados: mencionadosPorPost.get(l.id),
    quando: quandoRelativo(l.criado_em, agora),
    quandoAbsoluto: quandoAbsoluto(l.criado_em),
    editado: l.editado_em !== null,
    midias: l.imagens.map((i) => ({ url: urls.get(i.path), alt: i.alt ?? undefined, largura: i.largura, altura: i.altura })),
    meu: l.eh_meu,
    curtidas: l.curtidas,
    comentarios: l.comentarios,
    curtido: l.eu_curti,
    reacoes: reacoesPorPost.get(l.id),
    enquete: enquetesPorPost.get(l.id),
    podeEditar: l.eh_meu && agora.getTime() - new Date(l.criado_em).getTime() < JANELA_EDICAO_MS,
    evento: parseEventoNoFeed(l.evento) ?? undefined,
    agenda: parseAvisoAgenda(l.agenda) ?? undefined,
    tema: idTemaOuNulo(l.tema) ?? undefined,
    aniversario: lerCartaoAniversario(l.aniversario) ?? undefined,
  }));

  const ultimo = pagina[pagina.length - 1];
  const proximo = temMais && ultimo ? codificarCursor({ criadoEm: ultimo.criado_em, id: ultimo.id }) : null;
  return { posts, proximo };
}
