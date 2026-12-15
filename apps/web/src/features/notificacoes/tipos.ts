export type NotificacaoView = {
  id: string;
  frase: string;
  trecho?: string;
  href?: string;
  ator?: string;
  lida: boolean;
  quando: string;
  quandoAbsoluto: string;
};
export type PaginaNotificacoes = { itens: NotificacaoView[]; proximo: string | null };
export const TAMANHO_NOTIFICACOES = 20;
