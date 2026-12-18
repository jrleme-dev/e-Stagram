// Constantes e tipos da governança. Sem "server-only": o cliente usa os rótulos; quem decide é o banco.

export const MOTIVOS_DENUNCIA = [
  { valor: "spam", rotulo: "Spam ou propaganda" },
  { valor: "assedio", rotulo: "Assédio ou ofensa" },
  { valor: "conteudo_improprio", rotulo: "Conteúdo impróprio" },
  { valor: "dados_pessoais", rotulo: "Expõe dados pessoais" },
  { valor: "outro", rotulo: "Outro motivo" },
] as const;
export type MotivoDenuncia = (typeof MOTIVOS_DENUNCIA)[number]["valor"];
export const ROTULO_MOTIVO: Record<string, string> = Object.fromEntries(MOTIVOS_DENUNCIA.map((m) => [m.valor, m.rotulo]));

export type TipoAlvo = "post" | "comentario" | "perfil" | "instant";
// Na fila do admin também aparece "mensagem" (denúncia de conversa); membros não denunciam por aqui (usam denunciar_mensagem).
export type TipoAlvoAdmin = TipoAlvo | "mensagem";
export const ROTULO_ALVO: Record<TipoAlvoAdmin, string> = { post: "Post", comentario: "Comentário", perfil: "Perfil", instant: "Instant", mensagem: "Mensagem" };

export const LIMITE_DETALHE = 300;
export const MOTIVO_ADMIN_MIN = 3;
export const MOTIVO_ADMIN_MAX = 300;

export const ehMotivoDenuncia = (v: unknown): v is MotivoDenuncia => MOTIVOS_DENUNCIA.some((m) => m.valor === v);
export const ehTipoAlvo = (v: unknown): v is TipoAlvo => v === "post" || v === "comentario" || v === "perfil" || v === "instant";

export type AcaoMembro = "suspender" | "reativar" | "desativar" | "anonimizar";
export const ACOES_MEMBRO: Record<AcaoMembro, { rotulo: string; texto: string; variante: "secondary" | "danger" }> = {
  suspender: { rotulo: "Suspender", texto: "A pessoa perde o acesso agora e o conteúdo dela fica oculto. Dá para reativar depois.", variante: "secondary" },
  reativar: { rotulo: "Reativar", texto: "A pessoa volta a entrar e o conteúdo dela volta a aparecer.", variante: "secondary" },
  desativar: { rotulo: "Desativar", texto: "Encerra a conta: sem acesso e conteúdo oculto. Dá para reativar, anonimizar ou apagar depois.", variante: "danger" },
  anonimizar: { rotulo: "Anonimizar", texto: "Apaga nome, @usuário, bio, cargo, foto e e-mail. Não dá para desfazer. Os posts e comentários continuam ocultos.", variante: "danger" },
};
export const ehAcaoMembro = (v: unknown): v is AcaoMembro => typeof v === "string" && v in ACOES_MEMBRO;

export const STATUS_MEMBRO: Record<string, string> = { ativo: "Ativo", suspenso: "Suspenso", desativado: "Desativado" };

// Estado devolvido pelas Server Actions de governança (useActionState).
export type EstadoAdmin = { erro?: string; ok?: string; codigo?: string };

export type DenunciaAdmin = {
  id: string;
  tipo: TipoAlvoAdmin;
  motivo: string;
  detalhe: string | null;
  status: "aberta" | "procedente" | "improcedente";
  criada_em: string;
  denunciante: string | null;
  alvo_id: string;
  alvo_perfil_id: string;
  alvo_usuario: string;
  alvo_nome: string;
  alvo_status: string;
  trecho: string | null;
  removido: boolean;
  post_id: string | null;
  abertas: number;
  resolvida_em: string | null;
  resolucao: string | null;
};

export type MembroAdmin = {
  id: string;
  usuario: string;
  nome: string;
  email: string;
  papel: "membro" | "admin";
  status: "ativo" | "suspenso" | "desativado";
  anonimizado: boolean;
  criado_em: string;
  nome_ordem: string;
  posts: number;
  denuncias_abertas: number;
};

export type RegistroAuditoria = {
  id: number;
  ator: string | null;
  acao: string;
  alvo_tipo: string | null;
  alvo_id: string | null;
  motivo: string | null;
  criado_em: string;
};

export type PedidoSenha = { perfil_id: string; usuario: string; nome: string; criado_em: string };
