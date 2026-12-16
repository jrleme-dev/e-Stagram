export type ComentarioView = {
  id: string;
  texto: string;
  autor: { nome: string; usuario: string };
  quando: string;
  quandoAbsoluto: string;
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
