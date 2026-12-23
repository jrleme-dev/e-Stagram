"use server";

import { revalidatePath } from "next/cache";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { normalizarUsuario, usuarioValido } from "@/lib/validacao";
import { ehUuidTexto } from "@/features/agenda/tipos";
import { processarImagem } from "@/features/publicar/imagem";
import { obterEvento } from "./dados";
import { LIMITES, parametrosEvento } from "./tipos";

// Server Actions são endpoints públicos: validam o formato aqui; permissão, limite, contador e horário dos lembretes
// são do banco. Nenhum erro interno volta para a tela, só uma frase fixa.

const MENSAGENS: Record<string, string> = {
  titulo_invalido: "Confira o título (de 3 a 120 caracteres, em uma linha).",
  endereco_invalido: "Confira o endereço (de 5 a 200 caracteres, em uma linha) ou deixe em branco.",
  local_invalido: "Confira o local (de 2 a 120 caracteres, em uma linha).",
  descricao_invalida: "A descrição passa de 2000 caracteres ou tem caracteres não permitidos.",
  link_invalido: "O link precisa começar com https:// e não pode ter espaços nem usuário@.",
  datas_invalidas: "Confira as datas: o término deve ser depois do início e o evento precisa terminar no futuro.",
  capa_invalida: "Não foi possível usar a capa. Escolha outra imagem.",
  limite_eventos: "Você atingiu o limite de eventos criados nas últimas 24 horas. Tente de novo mais tarde.",
  limite_eventos_ativos: "Você já tem 2 eventos em andamento. Espere um terminar ou cancele um para criar outro.",
  limite_acoes: "Muitas ações em pouco tempo. Tente de novo em instantes.",
  limite_lembretes: "Você atingiu o limite de 200 lembretes ativos.",
  sem_permissao: "Você não tem permissão para esta ação.",
  evento_cancelado: "Este evento foi cancelado.",
  evento_encerrado: "Este evento já terminou.",
  evento_nao_encontrado: "Este evento não está mais disponível.",
  evento_invalido: "Não foi possível salvar. Atualize a página e tente de novo.",
  lembrete_passado: "O horário desta opção já passou.",
  motivo_invalido: "Informe um motivo de 3 a 300 caracteres.",
};
const ERRO_GENERICO = "Não foi possível agora. Tente de novo em instantes.";

function mensagemDe(erro: string): string {
  const chave = Object.keys(MENSAGENS).find((k) => erro.includes(k));
  return chave ? MENSAGENS[chave] : ERRO_GENERICO;
}

function atualizar(id?: string) {
  revalidatePath("/eventos", "layout");
  revalidatePath("/feed");
  if (id) revalidatePath(`/eventos/${id}`);
}

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; mensagem: string };

// --- Lembrar-me (membro) ---
export async function definirLembrete(evento: unknown, vespera: unknown, noDia: unknown): Promise<Resultado<{ vespera: boolean; noDia: boolean; total: number }>> {
  await exigirMembro({ proxima: "/eventos" });
  if (!ehUuidTexto(evento) || typeof vespera !== "boolean" || typeof noDia !== "boolean") return { ok: false, mensagem: MENSAGENS.evento_invalido };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("evento_lembrar", { p_evento: evento, p_vespera: vespera, p_no_dia: noDia });
  if (error) return { ok: false, mensagem: mensagemDe(error.message) };
  const r = (data ?? {}) as Record<string, unknown>;
  atualizar(evento);
  return { ok: true, vespera: r.vespera === true, noDia: r.no_dia === true, total: typeof r.total === "number" ? r.total : 0 };
}

// --- Criar e editar (o banco confere permissão de organizador, criador ou admin em cada chamada) ---
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const texto = (fd: FormData, k: string, max: number): string | null => {
  const v = fd.get(k);
  return typeof v === "string" && Array.from(v).length <= max * 2 ? v : null;
};
const instante = (v: FormDataEntryValue | null): string | null =>
  typeof v === "string" && v.length >= 20 && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null;

type Lido = { titulo: string; descricao: string; inicio: string; fim: string | null; diaInteiro: boolean; local: string; endereco: string; link: string | null; capa: File | null; alt: string };
function lerForm(fd: FormData): Lido | null {
  const titulo = texto(fd, "titulo", LIMITES.titulo);
  const descricao = texto(fd, "descricao", LIMITES.descricao);
  const local = texto(fd, "local", LIMITES.local);
  const endereco = texto(fd, "endereco", LIMITES.endereco);
  const link = texto(fd, "link", LIMITES.link);
  const alt = texto(fd, "alt", 200) ?? "";
  const inicio = instante(fd.get("inicio"));
  const fimBruto = fd.get("fim");
  const fim = fimBruto === null || fimBruto === "" ? null : instante(fimBruto);
  if (titulo === null || descricao === null || local === null || endereco === null || link === null || !inicio || (fimBruto !== null && fimBruto !== "" && !fim)) return null;
  const capa = fd.get("capa");
  return {
    titulo, descricao, local, endereco: endereco.trim(), inicio, fim, diaInteiro: fd.get("diaInteiro") === "1", link: link.trim() === "" ? null : link.trim(),
    capa: capa instanceof File && capa.size > 0 ? capa : null, alt: alt.trim(),
  };
}

type CapaEnviada = { path: string; largura: number; altura: number; alt: string | null };

/** Reencoda a capa no servidor (formato pelo conteúdo, sem EXIF) e envia para o balde privado dos posts. */
async function enviarCapa(supabase: Awaited<ReturnType<typeof criarClienteServidor>>, uid: string, postId: string, arquivo: File, alt: string, evitar: string | null): Promise<{ erro: string; capa?: undefined } | { capa: CapaEnviada; erro?: undefined }> {
  const p = await processarImagem(Buffer.from(await arquivo.arrayBuffer()));
  if (!p) return { erro: "A capa não é válida. Use JPEG, PNG ou WebP de até 2 MB." };
  for (let k = 0; k < 4; k++) {
    const caminho = `${uid}/${postId}/${k}.webp`;
    if (caminho === evitar) continue;
    const { error } = await supabase.storage.from("posts").upload(caminho, p.dados, { contentType: "image/webp", upsert: false });
    if (!error) return { capa: { path: caminho, largura: p.largura, altura: p.altura, alt: alt || null } };
  }
  return { erro: "Não foi possível enviar a capa. Tente de novo." };
}

export async function criarEvento(fd: FormData): Promise<Resultado<{ id: string }>> {
  const eu = await exigirMembro({ proxima: "/eventos/novo" });
  const postId = fd.get("id");
  const l = lerForm(fd);
  if (typeof postId !== "string" || !RE_UUID.test(postId) || !l) return { ok: false, mensagem: MENSAGENS.evento_invalido };
  const supabase = await criarClienteServidor();
  // Reenvio do mesmo formulário (clique duplo, rede lenta): o post já existe, então o evento também.
  const { data: ja } = await supabase.from("post").select("evento_id").eq("id", postId).maybeSingle();
  if (ja && ehUuidTexto(ja.evento_id)) return { ok: true, id: ja.evento_id };

  let capa: { path: string; largura: number; altura: number; alt: string | null } | null = null;
  if (l.capa) {
    const r = await enviarCapa(supabase, eu.id, postId, l.capa, l.alt, null);
    if (r.erro !== undefined) return { ok: false, mensagem: r.erro };
    capa = r.capa;
  }
  const { data, error } = await supabase.rpc("evento_criar", { p_post: postId, ...parametrosEvento(l, capa) });
  const id = (data as Record<string, unknown> | null)?.id;
  if (error || !ehUuidTexto(id)) {
    if (capa) await supabase.storage.from("posts").remove([capa.path]);
    return { ok: false, mensagem: error ? mensagemDe(error.message) : ERRO_GENERICO };
  }
  atualizar(id);
  return { ok: true, id };
}

export async function editarEvento(idBruto: unknown, fd: FormData): Promise<Resultado<{ id: string }>> {
  const eu = await exigirMembro({ proxima: "/eventos" });
  const l = lerForm(fd);
  if (!ehUuidTexto(idBruto) || !l) return { ok: false, mensagem: MENSAGENS.evento_invalido };
  const atual = await obterEvento(idBruto).catch(() => null);
  if (!atual || !atual.postId) return { ok: false, mensagem: MENSAGENS.evento_nao_encontrado };
  const supabase = await criarClienteServidor();
  let capa: { path: string; largura: number; altura: number; alt: string | null } | null = null;
  if (l.capa) {
    const r = await enviarCapa(supabase, eu.id, atual.postId, l.capa, l.alt, atual.capa?.path ?? null);
    if (r.erro !== undefined) return { ok: false, mensagem: r.erro };
    capa = r.capa;
  }
  const removerCapa = !capa && fd.get("removerCapa") === "1";
  const { error } = await supabase.rpc("evento_editar", { p_id: idBruto, ...parametrosEvento(l, capa), p_remover_capa: removerCapa });
  if (error) {
    if (capa) await supabase.storage.from("posts").remove([capa.path]);
    return { ok: false, mensagem: mensagemDe(error.message) };
  }
  atualizar(idBruto);
  return { ok: true, id: idBruto };
}

export async function cancelarEvento(id: unknown, motivo: unknown): Promise<Resultado> {
  await exigirMembro({ proxima: "/eventos" });
  if (!ehUuidTexto(id)) return { ok: false, mensagem: MENSAGENS.evento_invalido };
  const m = typeof motivo === "string" && motivo.trim() !== "" ? motivo.trim().slice(0, 300) : undefined;
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("evento_cancelar", { p_id: id, p_motivo: m });
  if (error) return { ok: false, mensagem: mensagemDe(error.message) };
  atualizar(id);
  return { ok: true };
}

export async function removerEvento(id: unknown, motivo: unknown): Promise<Resultado> {
  await exigirMembro({ admin: true, proxima: "/eventos" });
  if (!ehUuidTexto(id) || typeof motivo !== "string") return { ok: false, mensagem: MENSAGENS.evento_invalido };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("evento_remover", { p_id: id, p_motivo: motivo.trim().slice(0, 300) });
  if (error) return { ok: false, mensagem: mensagemDe(error.message) };
  atualizar();
  return { ok: true };
}

// --- Permissão de organizador (só admin com 2FA) ---
export async function concederOrganizador(usuarioBruto: unknown): Promise<{ ok: boolean; motivo?: "invalido" | "nao_encontrado" | "indisponivel" }> {
  await exigirMembro({ admin: true, proxima: "/admin/organizadores" });
  const usuario = typeof usuarioBruto === "string" ? normalizarUsuario(usuarioBruto.replace(/^@/, "")) : "";
  if (!usuarioValido(usuario)) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { data: alvo } = await supabase.from("perfil").select("id").eq("usuario", usuario).maybeSingle();
  if (!alvo || !ehUuidTexto(alvo.id)) return { ok: false, motivo: "nao_encontrado" };
  const { error } = await supabase.rpc("evento_conceder_organizador", { p_perfil: alvo.id });
  if (error) return { ok: false, motivo: error.message.includes("acao_nao_permitida") ? "nao_encontrado" : "indisponivel" };
  revalidatePath("/admin/organizadores");
  return { ok: true };
}

export async function revogarOrganizador(perfil: unknown): Promise<{ ok: boolean }> {
  await exigirMembro({ admin: true, proxima: "/admin/organizadores" });
  if (!ehUuidTexto(perfil)) return { ok: false };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("evento_revogar_organizador", { p_perfil: perfil });
  if (error) return { ok: false };
  revalidatePath("/admin/organizadores");
  return { ok: true };
}
