export type ComentarioView = {
  id: string;
  texto: string;
  autor: { nome: string; usuario: string };
  quando: string;
  quandoAbsoluto: string;
  /** Instante de criação (ISO); só para esconder o botão de editar depois da janela (quem decide é o banco). */
  criadoEm?: string;
  /** O texto foi alterado depois de publicado. */
  editado?: boolean;
  meu: boolean;
  /** Quantas respostas tem (0 numa resposta: só há um nível). */
  respostas: number;
  /** Usuários marcados com @ (confirmados pelo banco); só eles viram link. */
  mencionados?: string[];
  reacoes?: import("./reacoes-tipos").ResumoReacoes;
  /** Figurinha do comentário: `id` com `url` ausente = removida pela administração. */
  figurinha?: import("@/features/figurinhas/tipos").FigurinhaView;
};
export type PaginaComentarios = { comentarios: ComentarioView[]; proximo: string | null };
export const LIMITE_COMENTARIO = 500;
export const TAMANHO_COMENTARIOS = 20;
/** Janela de edição de um comentário (igual à do post; a regra de verdade está em `editar_comentario`). */
export const JANELA_EDICAO_MS = 30 * 60 * 1000;
