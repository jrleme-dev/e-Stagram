export type ComentarioView = {
  id: string;
  texto: string;
  autor: { nome: string; usuario: string };
  quando: string;
  quandoAbsoluto: string;
  meu: boolean;
  /** Quantas respostas tem (0 numa resposta: só há um nível). */
  respostas: number;
  reacoes?: import("./reacoes-tipos").ResumoReacoes;
};
export type PaginaComentarios = { comentarios: ComentarioView[]; proximo: string | null };
export const LIMITE_COMENTARIO = 500;
export const TAMANHO_COMENTARIOS = 20;
