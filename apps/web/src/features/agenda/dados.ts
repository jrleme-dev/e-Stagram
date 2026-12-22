import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import {
  parseEdicao, parseResumo, textoLimpo, ehData, ehTipo, ehUuidTexto,
  type Edicao, type EdicaoDeHoje, type LinhaEditor, type ResumoEdicao, type TipoEdicao,
} from "./tipos";

// Toda leitura da Agenda passa por funções do banco (as tabelas são fechadas). Aqui só se converte e valida o que volta;
// erro vira exceção (a página mostra "não foi possível carregar", nunca "vazio").

type Obj = Record<string, unknown>;
const linhas = (d: unknown): Obj[] => (Array.isArray(d) ? (d.filter((x) => typeof x === "object" && x !== null) as Obj[]) : []);

export async function listarEdicoes(tipo?: TipoEdicao): Promise<ResumoEdicao[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_listar", { p_tipo: tipo });
  if (error) throw new Error("falha_ao_carregar_agenda");
  return linhas(data).map(parseResumo).filter((e): e is ResumoEdicao => e !== null);
}

/** Edição publicada e dentro da guarda, ou null se não existe/venceu (o banco responde "edicao_nao_encontrada"). */
export async function obterEdicao(id: string): Promise<Edicao | null> {
  if (!ehUuidTexto(id)) return null;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_obter", { p_id: id });
  if (error) {
    if (error.message.includes("edicao_nao_encontrada")) return null;
    throw new Error("falha_ao_carregar_agenda");
  }
  return parseEdicao(data);
}

export async function edicoesDeHoje(): Promise<EdicaoDeHoje[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_hoje");
  if (error) throw new Error("falha_ao_carregar_agenda");
  const saida: EdicaoDeHoje[] = [];
  for (const l of linhas(data)) {
    const titulo = textoLimpo(l.titulo, 160, { linha: true });
    if (!ehUuidTexto(l.id) || !ehTipo(l.tipo) || !ehData(l.data) || titulo === null) continue;
    saida.push({
      id: l.id, tipo: l.tipo, data: l.data, titulo,
      subtitulo: l.subtitulo == null ? null : textoLimpo(l.subtitulo, 240, { linha: true }),
      secoes: Array.isArray(l.secoes) ? l.secoes.filter((s): s is string => s === "hoje" || s === "clipping" || s === "saude" || s === "quiz") : [],
    });
  }
  return saida;
}

export async function meuPlacar(): Promise<{ respondidas: number; acertos: number }> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_meu_placar");
  if (error) throw new Error("falha_ao_carregar_agenda");
  const l = linhas(data)[0];
  const n = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0);
  return { respondidas: n(l?.respondidas), acertos: n(l?.acertos) };
}

export async function souEditor(): Promise<boolean> {
  try {
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("agenda_sou_editor");
    return !error && data === true;
  } catch {
    return false;
  }
}

// ---- Editor (a permissão é conferida de novo dentro de cada função do banco) ----

export async function listarParaEditor(): Promise<LinhaEditor[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_editor_listar");
  if (error) throw new Error("falha_ao_carregar_agenda");
  const saida: LinhaEditor[] = [];
  for (const l of linhas(data)) {
    const titulo = textoLimpo(l.titulo, 160, { linha: true });
    if (!ehUuidTexto(l.id) || !ehTipo(l.tipo) || !ehData(l.data) || titulo === null || typeof l.atualizada_em !== "string") continue;
    saida.push({
      id: l.id, tipo: l.tipo, data: l.data, titulo, estado: l.estado === "publicada" ? "publicada" : "rascunho",
      atualizadaEm: l.atualizada_em, criadaPor: typeof l.criada_por_nome === "string" ? l.criada_por_nome : null,
    });
  }
  return saida;
}

export async function obterParaEditor(id: string): Promise<Edicao | null> {
  if (!ehUuidTexto(id)) return null;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_editor_obter", { p_id: id });
  if (error) {
    if (error.message.includes("edicao_nao_encontrada")) return null;
    throw new Error("falha_ao_carregar_agenda");
  }
  return parseEdicao(data);
}

export type EditorAgenda = { perfilId: string; usuario: string; nome: string; concedidoEm: string };
export async function listarEditores(): Promise<EditorAgenda[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_listar_editores");
  if (error) throw new Error("falha_ao_carregar_agenda");
  const saida: EditorAgenda[] = [];
  for (const l of linhas(data)) {
    if (!ehUuidTexto(l.perfil_id) || typeof l.usuario !== "string" || typeof l.nome !== "string" || typeof l.concedido_em !== "string") continue;
    saida.push({ perfilId: l.perfil_id, usuario: l.usuario, nome: l.nome, concedidoEm: l.concedido_em });
  }
  return saida;
}
