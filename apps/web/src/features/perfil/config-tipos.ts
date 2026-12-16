// Constantes e tipos das configurações da conta. Sem "use server": o cliente usa; quem decide é o banco.
export const LIMITE_NOME = 60;
export const LIMITE_BIO = 160;
export const LIMITE_CARGO_SETOR = 60;
export type EstadoConfig = { erro?: string; ok?: string };
export type ResultadoFoto = { ok: true } | { ok: false; motivo: "imagem" | "limite" | "indisponivel" };
export const contarPontos = (t: string) => Array.from(t).length;
