// Constantes e tipos dos Instants. Sem "server-only": o cliente usa os rótulos; quem decide é o banco.

// Reações: lista fixa de códigos (sem texto livre; DM está fora da v1). O banco guarda o código; a tela mostra o emoji.
export const REACOES = [
  { codigo: "coracao", emoji: "❤️", rotulo: "Coração" },
  { codigo: "riso", emoji: "😂", rotulo: "Riso" },
  { codigo: "surpresa", emoji: "😮", rotulo: "Surpresa" },
  { codigo: "triste", emoji: "😢", rotulo: "Tristeza" },
  { codigo: "joia", emoji: "👍", rotulo: "Joia" },
  { codigo: "fogo", emoji: "🔥", rotulo: "Fogo" },
] as const;
export type CodigoReacao = (typeof REACOES)[number]["codigo"];
export const ehReacao = (v: unknown): v is CodigoReacao => REACOES.some((r) => r.codigo === v);
export const emojiDaReacao = (codigo: string | null): string | null => REACOES.find((r) => r.codigo === codigo)?.emoji ?? null;
export const rotuloDaReacao = (codigo: string | null): string | null => REACOES.find((r) => r.codigo === codigo)?.rotulo ?? null;

export const LIMITE_LEGENDA = 100;
export const JANELA_DESFAZER_SEG = 10;
export const LADO_MAXIMO_INSTANT = 1280;

export type InstantRecebido = { id: string; autorUsuario: string; autorNome: string; quando: string; expiraEm: string; expiraQuando: string };

export type DestinatarioInstant = { usuario: string; nome: string; visto: boolean; vistoQuando: string | null; reacao: string | null };
export type InstantEnviado = {
  id: string;
  legenda: string | null;
  quando: string;
  expiraQuando: string;
  destinatarios: number;
  vistos: number;
  reacoes: number;
  quem: DestinatarioInstant[];
};

// Resultados das Server Actions (ficam aqui porque um arquivo "use server" só pode exportar funções).
export type ResultadoEnvio =
  | { ok: true; id: string; destinatarios: number }
  | { ok: false; motivo: "imagem" | "legenda" | "sem_destinatarios" | "limite" | "indisponivel" };
export type ResultadoDesfazer = { ok: boolean };
export type ResultadoAbrir =
  | { ok: true; url: string; legenda: string | null; autorNome: string; autorUsuario: string }
  | { ok: false; motivo: "indisponivel" | "limite" | "falha_arquivo" };
export type ResultadoReacao = { ok: true } | { ok: false; motivo: "ja_reagiu" | "indisponivel" | "limite" };
export type ResultadoVerAdmin = { ok: true; url: string; legenda: string | null } | { ok: false };
export type ResultadoSilenciar = { ok: true } | { ok: false; motivo: "invalido" | "limite" | "indisponivel" };
export type InstantSilenciado = { usuario: string; nome: string };
