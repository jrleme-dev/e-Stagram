import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ehUuidTexto } from "@/features/agenda/tipos";
import {
  parseEvento, parseLembreteMeu, parseResumo,
  type AbaEventos, type Evento, type LembreteMeu, type ResumoEvento,
} from "./tipos";

// Toda leitura passa por funções do banco (que conferem membro ativo). Erro vira exceção: a página mostra
// "não foi possível carregar", nunca "vazio".
type Obj = Record<string, unknown>;
const linhas = (d: unknown): Obj[] => (Array.isArray(d) ? (d.filter((x) => typeof x === "object" && x !== null) as Obj[]) : []);

const TTL_URL_S = 3600;

export async function listarEventos(aba: AbaEventos): Promise<ResumoEvento[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("evento_listar", { p_aba: aba });
  if (error) throw new Error("falha_ao_carregar_eventos");
  return linhas(data).map(parseResumo).filter((e): e is ResumoEvento => e !== null);
}

/** Evento disponível (dentro da guarda), ou null se não existe/venceu. */
export async function obterEvento(id: string): Promise<Evento | null> {
  if (!ehUuidTexto(id)) return null;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("evento_obter", { p_id: id });
  if (error) {
    if (error.message.includes("evento_nao_encontrado")) return null;
    throw new Error("falha_ao_carregar_eventos");
  }
  return parseEvento(data);
}

export async function meusLembretes(): Promise<LembreteMeu[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("evento_meus_lembretes");
  if (error) throw new Error("falha_ao_carregar_eventos");
  return linhas(data).map(parseLembreteMeu).filter((e): e is LembreteMeu => e !== null);
}

export async function souOrganizador(): Promise<boolean> {
  try {
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("evento_sou_organizador");
    return !error && data === true;
  } catch {
    return false;
  }
}

/** URLs assinadas e curtas das capas (balde privado de posts). Quem não pode ler a imagem fica sem URL. */
export async function urlsDeCapas(caminhos: Array<string | null | undefined>): Promise<Map<string, string>> {
  const unicos = [...new Set(caminhos.filter((c): c is string => typeof c === "string" && c.length > 0))];
  const mapa = new Map<string, string>();
  if (unicos.length === 0) return mapa;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.storage.from("posts").createSignedUrls(unicos, TTL_URL_S);
  for (const a of data ?? []) if (a.path && a.signedUrl) mapa.set(a.path, a.signedUrl);
  return mapa;
}

export type OrganizadorEvento = { perfilId: string; usuario: string; nome: string; concedidoEm: string };
export async function listarOrganizadores(): Promise<OrganizadorEvento[]> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("evento_listar_organizadores");
  if (error) throw new Error("falha_ao_carregar_eventos");
  const saida: OrganizadorEvento[] = [];
  for (const l of linhas(data)) {
    if (!ehUuidTexto(l.perfil_id) || typeof l.usuario !== "string" || typeof l.nome !== "string" || typeof l.concedido_em !== "string") continue;
    saida.push({ perfilId: l.perfil_id, usuario: l.usuario, nome: l.nome, concedidoEm: l.concedido_em });
  }
  return saida;
}
