// Tipos e regras puras das mensagens diretas (ticket 48b). Sem "server-only": o cliente usa para mesclar e
// calcular intervalos; quem decide permissão, limite e contador é sempre o banco.

export const LIMITE_TEXTO = 1000;
export const JANELA_EDICAO_MS = 30 * 60 * 1000;
export const TAMANHO_PAGINA = 50;

export type MensagemView = {
  id: number;
  minha: boolean;
  texto: string | null;
  respostaA: number | null;
  respostaTexto: string | null;
  respostaRemovida: boolean;
  criadaEm: string;
  editadaEm: string | null;
  removidaEm: string | null;
  atualizadaEm: string;
  /** Só no cliente: mensagem ainda não confirmada pelo servidor. */
  pendente?: boolean;
  /** Só no cliente: identificador gerado na tela (envio idempotente). */
  idCliente?: string;
};

export type ConversaView = {
  id: string;
  outroId: string | null;
  usuario: string | null;
  nome: string | null;
  indisponivel: boolean;
  ultimoTexto: string | null;
  ultimaRemovida: boolean;
  ultimaMinha: boolean;
  quando: string;
  naoLidas: number;
  silenciada: boolean;
  podeEnviar: boolean;
};

export type EstadoConversaView = {
  outroId: string | null;
  usuario: string | null;
  nome: string | null;
  indisponivel: boolean;
  podeEnviar: boolean;
  silenciada: boolean;
  naoLidas: number;
  outroLidoAte: number | null;
};

export type PaginaMensagens = { itens: MensagemView[]; temMais: boolean };

export type Marcas = { depois: number | null; desde: string | null };

/** Texto aparado e conferido (1 a 1000 caracteres, sem caracteres de controle); null se inválido. Contagem por pontos de código, igual ao banco. */
export function textoMensagem(bruto: unknown): string | null {
  if (typeof bruto !== "string") return null;
  const t = bruto.replace(/\r/g, "").trim();
  const n = Array.from(t).length;
  if (n < 1 || n > LIMITE_TEXTO) return null;
  if (/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(t)) return null;
  return t;
}

/** Junta mensagens novas ou atualizadas à lista atual: por id, substitui e mantém em ordem crescente (pendentes têm id negativo e ficam no fim). */
export function mesclar(atual: MensagemView[], novas: MensagemView[]): MensagemView[] {
  if (novas.length === 0) return atual;
  const porId = new Map<number, MensagemView>();
  for (const m of atual) porId.set(m.id, m);
  for (const m of novas) porId.set(m.id, { ...m });
  const lista = Array.from(porId.values());
  return lista.sort((a, b) => (a.pendente ? 1 : 0) - (b.pendente ? 1 : 0) || a.id - b.id);
}

/** Maior id e maior atualizada_em já vistos, para a consulta incremental. Ignora pendentes. */
export function marcasDe(msgs: MensagemView[]): Marcas {
  let depois: number | null = null;
  let desde: string | null = null;
  for (const m of msgs) {
    if (m.pendente) continue;
    if (depois === null || m.id > depois) depois = m.id;
    if (desde === null || m.atualizadaEm > desde) desde = m.atualizadaEm;
  }
  return { depois, desde };
}

/** Intervalo entre consultas: curto com a conversa aberta e visível; some (null) com a aba escondida; mais longo se a conversa está parada. */
export function intervaloConversa(opcoes: { visivel: boolean; msSemNovidade: number }): number | null {
  if (!opcoes.visivel) return null;
  if (opcoes.msSemNovidade < 60_000) return 3_000;
  if (opcoes.msSemNovidade < 5 * 60_000) return 5_000;
  return 10_000;
}

export const INTERVALO_LISTA_MS = 30_000;

export function podeEditar(m: MensagemView, agora: number): boolean {
  if (!m.minha || m.removidaEm || m.pendente) return false;
  const t = Date.parse(m.criadaEm);
  return Number.isFinite(t) && agora - t < JANELA_EDICAO_MS;
}

export type MotivoErro = "limite" | "indisponivel" | "invalido" | "nao_editavel" | "rede";

/** Traduz o erro do banco para um motivo fixo; nunca repassa texto interno. */
export function motivoDoErro(mensagem: string): MotivoErro {
  if (mensagem.includes("limite_mensagens") || mensagem.includes("limite_conversas") || mensagem.includes("limite_acoes") || mensagem.includes("limite_denuncias")) return "limite";
  if (mensagem.includes("conversa_indisponivel") || mensagem.includes("alvo_nao_encontrado") || mensagem.includes("sem_permissao")) return "indisponivel";
  if (mensagem.includes("texto_invalido") || mensagem.includes("mensagem_invalida") || mensagem.includes("acao_invalida") || mensagem.includes("denuncia_invalida")) return "invalido";
  if (mensagem.includes("mensagem_nao_editavel")) return "nao_editavel";
  return "rede";
}

export const FRASE_ERRO: Record<MotivoErro, string> = {
  limite: "Muitas mensagens em pouco tempo. Aguarde um pouco e tente de novo.",
  indisponivel: "Esta conversa não está disponível agora.",
  invalido: "Confira o texto (de 1 a 1.000 caracteres).",
  nao_editavel: "Só dá para editar até 30 minutos depois de enviar.",
  rede: "Não foi possível concluir agora. Tente de novo.",
};

export type Resultado<T = unknown> = ({ ok: true } & T) | { ok: false; motivo: MotivoErro };
