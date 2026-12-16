export type FigurinhaView = { id: string; url?: string; animada: boolean; minha?: boolean; somUrl?: string };
export type PaginaFigurinhas = { itens: FigurinhaView[]; proximo: string | null };
export const TAMANHO_FIGURINHAS = 30;
export const TTL_URL_FIGURINHA_S = 3600;
