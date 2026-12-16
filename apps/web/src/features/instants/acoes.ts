"use server";

import { ehUuid } from "@/features/interacoes/cursor";
import { exigirMembro } from "@/lib/sessao";
import { normalizarUsuario, usuarioValido } from "@/lib/validacao";
import { revalidatePath } from "next/cache";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { BYTES_MAXIMOS_ENTRADA, processarInstant } from "./imagem";
import {
  ehReacao, LIMITE_LEGENDA,
  type ResultadoAbrir, type ResultadoDesfazer, type ResultadoSilenciar, type ResultadoEnvio, type ResultadoReacao, type ResultadoVerAdmin,
} from "./tipos";

// Server Actions são endpoints públicos: validam o formato aqui; permissão, limite, "já vi" e expiração são do banco (RPC).
// Nenhum erro interno volta para a tela, só um motivo curto. Nada disto vai para log.

const CONTROLE = /[\u0000-\u001F\u007F]/;
const TTL_URL_SEGUNDOS = 30;

// --- Enviar ---
export async function enviarInstant(fd: FormData): Promise<ResultadoEnvio> {
  const eu = await exigirMembro({ proxima: "/instants/novo" });
  const id = fd.get("id");
  const foto = fd.get("foto");
  const legendaBruta = fd.get("legenda");
  if (!ehUuid(id) || !(foto instanceof File) || foto.size === 0 || foto.size > BYTES_MAXIMOS_ENTRADA) return { ok: false, motivo: "imagem" };
  const legenda = typeof legendaBruta === "string" ? legendaBruta.trim() : "";
  if (Array.from(legenda).length > LIMITE_LEGENDA || CONTROLE.test(legenda)) return { ok: false, motivo: "legenda" };

  // Reencode no servidor; o nome do arquivo é gerado aqui (<autor>/<id>.jpg), o que veio do cliente nunca é usado.
  const jpeg = await processarInstant(Buffer.from(await foto.arrayBuffer()));
  if (!jpeg) return { ok: false, motivo: "imagem" };

  const supabase = await criarClienteServidor();
  const caminho = `${eu.id}/${id}.jpg`;
  const { error: erroEnvio } = await supabase.storage.from("instants").upload(caminho, jpeg, { contentType: "image/jpeg", upsert: false });
  // Reenvio do mesmo formulário (rede lenta): o arquivo já existe e o banco responde de forma idempotente.
  const jaExistia = !!erroEnvio && /exist|duplicate/i.test(erroEnvio.message);
  if (erroEnvio && !jaExistia) return { ok: false, motivo: "indisponivel" };

  const { data, error } = await supabase.rpc("enviar_instant", { p_id: id, p_legenda: legenda === "" ? undefined : legenda });
  if (error) {
    if (!jaExistia) await supabase.storage.from("instants").remove([caminho]);
    const m = error.message;
    if (m.includes("sem_destinatarios")) return { ok: false, motivo: "sem_destinatarios" };
    if (m.includes("limite_instants") || m.includes("limite_acoes")) return { ok: false, motivo: "limite" };
    if (m.includes("texto_invalido")) return { ok: false, motivo: "legenda" };
    if (m.includes("arquivo_invalido")) return { ok: false, motivo: "imagem" };
    return { ok: false, motivo: "indisponivel" };
  }
  return { ok: true, id, destinatarios: typeof data === "number" ? data : 0 };
}

// --- Desfazer (até 10 s depois de enviar, se ninguém abriu) ---
export async function desfazerInstant(id: unknown): Promise<ResultadoDesfazer> {
  const eu = await exigirMembro();
  if (!ehUuid(id)) return { ok: false };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("desfazer_instant", { p_id: id });
  if (error) return { ok: false };
  // O banco já marcou como desfeito; aqui só se apaga o arquivo (a limpeza automática pega o que sobrar).
  if (typeof data === "string" && data.startsWith(`${eu.id}/`)) await supabase.storage.from("instants").remove([data]);
  return { ok: true };
}

// --- Abrir (visualização única) ---
// O banco marca "visto" de forma atômica; só quem conseguiu abrir recebe a URL assinada, de 30 s.
export async function abrirInstant(id: unknown): Promise<ResultadoAbrir> {
  await exigirMembro({ proxima: "/instants" });
  if (!ehUuid(id)) return { ok: false, motivo: "indisponivel" };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("abrir_instant", { p_id: id });
  if (error) return { ok: false, motivo: error.message.includes("limite_acoes") ? "limite" : "indisponivel" };
  const r = data as { arquivo_path?: string; legenda?: string | null; autor_nome?: string; autor_usuario?: string } | null;
  if (!r?.arquivo_path || !r.autor_nome || !r.autor_usuario) return { ok: false, motivo: "indisponivel" };

  let url: string | undefined;
  for (let tentativa = 0; tentativa < 2 && !url; tentativa++) {
    const { data: assinada } = await supabase.storage.from("instants").createSignedUrl(r.arquivo_path, TTL_URL_SEGUNDOS);
    url = assinada?.signedUrl;
  }
  // O Instant já foi marcado como visto; sem URL, não há como mostrar (a tela explica).
  if (!url) return { ok: false, motivo: "falha_arquivo" };
  return { ok: true, url, legenda: r.legenda ?? null, autorNome: r.autor_nome, autorUsuario: r.autor_usuario };
}

// --- Reagir (um emoji de uma lista fixa) ---
export async function reagirInstant(id: unknown, reacao: unknown): Promise<ResultadoReacao> {
  await exigirMembro();
  if (!ehUuid(id) || !ehReacao(reacao)) return { ok: false, motivo: "indisponivel" };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("reagir_instant", { p_id: id, p_reacao: reacao });
  if (!error) return { ok: true };
  if (error.message.includes("ja_reagiu")) return { ok: false, motivo: "ja_reagiu" };
  if (error.message.includes("limite_acoes")) return { ok: false, motivo: "limite" };
  return { ok: false, motivo: "indisponivel" };
}

// --- Admin: ver a foto de um Instant denunciado (a leitura é auditada no banco ANTES da URL assinada) ---
export async function verInstantDenunciado(id: unknown): Promise<ResultadoVerAdmin> {
  await exigirMembro({ admin: true, proxima: "/admin/denuncias" });
  if (!ehUuid(id)) return { ok: false };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_ver_instant_denunciado", { p_id: id });
  const r = data as { arquivo_path?: string; legenda?: string | null } | null;
  if (error || !r?.arquivo_path) return { ok: false };
  const { data: assinada } = await supabase.storage.from("instants").createSignedUrl(r.arquivo_path, TTL_URL_SEGUNDOS);
  if (!assinada?.signedUrl) return { ok: false };
  return { ok: true, url: assinada.signedUrl, legenda: r.legenda ?? null };
}

// --- Silenciar remetente ---
// O banco decide tudo (limite de 200, quem pode ser silenciado, idempotência). Aqui só se traduz @usuario em id.
async function idDoUsuario(supabase: Awaited<ReturnType<typeof criarClienteServidor>>, bruto: unknown): Promise<string | null> {
  const usuario = normalizarUsuario(bruto);
  if (!usuarioValido(usuario)) return null;
  const { data } = await supabase.from("perfil").select("id").eq("usuario", usuario).maybeSingle();
  return data?.id ?? null;
}

export async function silenciarInstants(usuario: unknown): Promise<ResultadoSilenciar> {
  await exigirMembro();
  const supabase = await criarClienteServidor();
  const id = await idDoUsuario(supabase, usuario);
  if (!id) return { ok: false, motivo: "invalido" };
  const { error } = await supabase.rpc("silenciar_instants", { p_perfil: id });
  if (!error) {
    revalidatePath("/instants");
    return { ok: true };
  }
  if (error.message.includes("limite_silenciados") || error.message.includes("limite_acoes")) return { ok: false, motivo: "limite" };
  if (error.message.includes("perfil_invalido")) return { ok: false, motivo: "invalido" };
  return { ok: false, motivo: "indisponivel" };
}

export async function desilenciarInstants(usuario: unknown): Promise<ResultadoSilenciar> {
  await exigirMembro();
  const supabase = await criarClienteServidor();
  const id = await idDoUsuario(supabase, usuario);
  if (!id) return { ok: false, motivo: "invalido" };
  const { error } = await supabase.rpc("desilenciar_instants", { p_perfil: id });
  if (error) return { ok: false, motivo: error.message.includes("limite_acoes") ? "limite" : "indisponivel" };
  revalidatePath("/instants");
  return { ok: true };
}
