// Modelo de exibição de um post. Serve ao feed real e à prévia (dados fictícios): o que não existe ainda
// (curtidas, comentários) fica opcional e some da tela quando ausente.
export type MidiaView = { alt?: string; url?: string; largura?: number; altura?: number };

export type PostView = {
  id: string;
  autor: { id?: string; nome: string; usuario: string; cargo?: string };
  texto: string;
  /** Usuários marcados com @ que existem e estão ativos (viram link). */
  mencionados?: string[];
  quando: string;
  quandoAbsoluto: string;
  editado?: boolean;
  midias: MidiaView[];
  curtidas?: number;
  comentarios?: number;
  curtido?: boolean;
  /** Reações por tipo e a minha (ausente na prévia). */
  reacoes?: import("@/features/interacoes/reacoes-tipos").ResumoReacoes;
  meu?: boolean;
  /** Enquete do post (ausente na maioria dos posts). */
  enquete?: import("@/features/enquetes/tipos").EnqueteView;
  /** Só o autor vê o botão de editar, e só dentro da janela de 30 min (o banco é quem decide de verdade). */
  podeEditar?: boolean;
  /** Presente quando o post é o anúncio de um evento da empresa (o cartão de evento substitui o texto). */
  evento?: import("@/features/eventos/tipos").EventoNoFeed;
  /** Presente quando o post é o aviso de uma Agenda publicada (cartão com o botão para a edição). */
  agenda?: import("@/features/agenda/aviso").AvisoAgenda;
  /** Tema do post (ticket 68): um dos ids de features/temas/catalogo.ts; id desconhecido é ignorado e o post aparece normal. */
  tema?: string;
  /** Presente quando o post é o cartão de aniversário do dia (post do sistema; só mostra as pessoas que quem vê pode ver). */
  aniversario?: import("@/features/aniversarios/tipos").CartaoAniversario;
};

export const JANELA_EDICAO_MS = 30 * 60 * 1000;

export type AbaFeed = "seguindo" | "geral";
export const ABAS_FEED: readonly AbaFeed[] = ["seguindo", "geral"];
export function abaValida(v: unknown): v is AbaFeed {
  return v === "seguindo" || v === "geral";
}

export type PaginaFeed = { posts: PostView[]; proximo: string | null };

export const COOKIE_ABA = "aba_feed";
