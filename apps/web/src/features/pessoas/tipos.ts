export type PessoaView = { id: string; usuario: string; nome: string; detalhe?: string; euSigo: boolean; ehEu: boolean };
export type PaginaPessoas = { pessoas: PessoaView[]; proximo: string | null };
export const TAMANHO_PESSOAS = 20;
export const TAMANHO_BUSCA_MAX = 40;
export type TipoLista = "seguidores" | "seguindo";
