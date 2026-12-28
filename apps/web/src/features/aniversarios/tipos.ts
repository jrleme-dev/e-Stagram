// Aniversários (ticket 69): tipos e validações compartilhados (cliente e servidor). Nada aqui decide permissão: a data só é
// devolvida pelo banco a quem pode vê-la (a própria pessoa e seguidores mútuos); o formato é conferido de novo antes de ir à tela.
export const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
] as const;

/** Dias do mês no calendário do aniversário: fevereiro tem 29 (quem nasceu em 29/02 comemora em 28/02 nos anos comuns). */
export function diasDoMes(mes: number): number {
  return mes === 2 ? 29 : [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

export type DataAniversario = { mes: number; dia: number };

/** Aceita número ou texto numérico inteiro; devolve a data ou null. O banco valida de novo. */
export function lerData(mes: unknown, dia: unknown): DataAniversario | null {
  const m = typeof mes === "string" && /^\d{1,2}$/.test(mes) ? Number(mes) : mes;
  const d = typeof dia === "string" && /^\d{1,2}$/.test(dia) ? Number(dia) : dia;
  if (typeof m !== "number" || typeof d !== "number" || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > diasDoMes(m)) return null;
  return { mes: m, dia: d };
}

/** "1º de março", "15 de março". */
export function rotuloData({ mes, dia }: DataAniversario): string {
  return `${dia === 1 ? "1º" : dia} de ${MESES[mes - 1]}`;
}

export const ERROS_ANIVERSARIO: Record<string, string> = {
  aniversario_invalido: "Essa data não existe. Confira o dia e o mês.",
  limite_aniversario: "Você já alterou sua data 3 vezes nos últimos 30 dias. Tente de novo mais tarde.",
  sem_permissao: "Sem permissão.",
};

// --- Menu "Aniversariantes do mês" ---
export type Aniversariante = { perfilId: string; usuario: string; nome: string; dia: number; eu: boolean; hoje: boolean; postId: string | null };

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ehUuid = (v: unknown): v is string => typeof v === "string" && RE_UUID.test(v);
const texto = (v: unknown, max: number): v is string => typeof v === "string" && v.length >= 1 && v.length <= max;

export function lerAniversariante(bruto: unknown): Aniversariante | null {
  if (!bruto || typeof bruto !== "object") return null;
  const l = bruto as Record<string, unknown>;
  if (!ehUuid(l.perfil_id) || !texto(l.usuario, 40) || !texto(l.nome, 120)) return null;
  if (typeof l.dia !== "number" || !Number.isInteger(l.dia) || l.dia < 1 || l.dia > 31) return null;
  if (typeof l.eu !== "boolean" || typeof l.hoje !== "boolean") return null;
  if (l.post_id !== null && l.post_id !== undefined && !ehUuid(l.post_id)) return null;
  return { perfilId: l.perfil_id, usuario: l.usuario, nome: l.nome, dia: l.dia, eu: l.eu, hoje: l.hoje, postId: typeof l.post_id === "string" ? l.post_id : null };
}

/** "2026-12" -> { ano, mes }; fora do intervalo aceito pelo banco (2020 a 2100) vira null. */
export function lerMesAno(bruto: unknown): { ano: number; mes: number } | null {
  if (typeof bruto !== "string") return null;
  const m = /^(\d{4})-(\d{2})$/.exec(bruto);
  if (!m) return null;
  const ano = Number(m[1]);
  const mes = Number(m[2]);
  if (ano < 2020 || ano > 2100 || mes < 1 || mes > 12) return null;
  return { ano, mes };
}

export const textoMesAno = (ano: number, mes: number) => `${ano}-${String(mes).padStart(2, "0")}`;

/** Mês vizinho (delta -1 ou +1), com virada de ano; devolve null se sair do intervalo aceito. */
export function mesVizinho({ ano, mes }: { ano: number; mes: number }, delta: -1 | 1): { ano: number; mes: number } | null {
  const total = ano * 12 + (mes - 1) + delta;
  const a = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return a < 2020 || a > 2100 ? null : { ano: a, mes: m };
}

// --- Cartão do dia (campo `aniversario` de feed_posts) ---
export type PessoaCartao = { id: string; usuario: string; nome: string; eu: boolean };
export type CartaoAniversario = { dia: string; pessoas: PessoaCartao[]; visto: boolean };

/** O banco já filtra as pessoas pela relação de quem vê; aqui só se confere o formato. Forma inesperada = post normal. */
export function lerCartaoAniversario(bruto: unknown): CartaoAniversario | null {
  if (!bruto || typeof bruto !== "object") return null;
  const b = bruto as Record<string, unknown>;
  if (typeof b.dia !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.dia) || typeof b.visto !== "boolean") return null;
  if (!Array.isArray(b.pessoas) || b.pessoas.length < 1 || b.pessoas.length > 200) return null;
  const pessoas: PessoaCartao[] = [];
  for (const p of b.pessoas) {
    if (!p || typeof p !== "object") return null;
    const x = p as Record<string, unknown>;
    if (!ehUuid(x.id) || !texto(x.usuario, 40) || !texto(x.nome, 120) || typeof x.eu !== "boolean") return null;
    pessoas.push({ id: x.id, usuario: x.usuario, nome: x.nome, eu: x.eu });
  }
  return { dia: b.dia, pessoas, visto: b.visto };
}

export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;

/** Texto fixo do cartão, igual ao que o banco grava no post. */
export function tituloCartao(pessoas: readonly PessoaCartao[]): string {
  return pessoas.length === 1 ? `Hoje é aniversário de ${pessoas[0]!.nome}` : "Aniversariantes de hoje";
}

/** Iniciais dos dias da semana, a partir do domingo (cabeçalho do calendário do mês). */
export const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"] as const;

/** Quantos dias o mês tem e em que dia da semana ele começa (0 = domingo), para montar a grade do calendário. Só calendário, sem fuso. */
export function gradeDoMes(ano: number, mes: number): { vazios: number; dias: number } {
  return { vazios: new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay(), dias: new Date(Date.UTC(ano, mes, 0)).getUTCDate() };
}

/** "Dezembro de 2026" (título do mês, com a inicial maiúscula). */
export function tituloMes(ano: number, mes: number): string {
  const nome = MESES[mes - 1] ?? "";
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${ano}`;
}

/** "28 de dezembro" para o selo "Hoje" do resumo (o dia 1 não leva "º" aqui: é uma data corrida, não o rótulo do perfil). */
export function rotuloHoje(mes: number, dia: number): string {
  return `${dia} de ${MESES[mes - 1] ?? ""}`;
}

/** Abreviação de três letras do mês para o ícone de data da lista ("dez"). */
export function mesCurto(mes: number): string {
  return (MESES[mes - 1] ?? "").slice(0, 3);
}
