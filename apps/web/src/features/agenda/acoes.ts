"use server";

import { revalidatePath } from "next/cache";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { normalizarUsuario, usuarioValido } from "@/lib/validacao";
import { obterParaEditor } from "./dados";
import { dadosDeEdicao, dadosDeEstado } from "./rascunho";
import { ehData, ehTipo, ehUuidTexto, textoLimpo, type TipoEdicao } from "./tipos";
import { ErroPdf, LIMITES_PDF, MENSAGEM_ERRO_PDF, type Alerta, type CodigoErroPdf } from "./pdf/modelo";
import { lerPdfAgenda } from "./pdf/ler";
import type { ResumoLeitura } from "./pdf/resultado";

// Server Actions são endpoints públicos: validam o formato aqui; permissão, limite, gabarito e contador são do banco.
// Nenhum erro interno volta para a tela, só um motivo curto.

export type Motivo = "invalido" | "sem_permissao" | "limite" | "indisponivel" | "data_ocupada" | "vazia" | "data_invalida" | "nao_encontrada";

function motivoDe(mensagem: string): Motivo {
  if (mensagem.includes("sem_permissao")) return "sem_permissao";
  if (mensagem.includes("limite_")) return "limite";
  if (mensagem.includes("data_ocupada")) return "data_ocupada";
  if (mensagem.includes("edicao_vazia")) return "vazia";
  if (mensagem.includes("data_invalida")) return "data_invalida";
  if (mensagem.includes("edicao_nao_encontrada") || mensagem.includes("edicao_invalida")) return "nao_encontrada";
  if (mensagem.includes("dados_invalidos") || mensagem.includes("titulo_invalido") || mensagem.includes("tipo_invalido") || mensagem.includes("escolha_invalida")) return "invalido";
  return "indisponivel";
}

function atualizar() {
  revalidatePath("/agenda", "layout");
  revalidatePath("/feed");
}

// --- Quiz (membro) ---
export type ResultadoQuiz =
  | { ok: true; jaRespondida: boolean; escolhida: number; correta: number; acertou: boolean; explicacao: string | null; respondidas: number; acertos: number }
  | { ok: false; motivo: Motivo };

export async function responderQuiz(edicao: unknown, escolha: unknown): Promise<ResultadoQuiz> {
  await exigirMembro({ proxima: "/agenda" });
  if (!ehUuidTexto(edicao) || typeof escolha !== "number" || !Number.isInteger(escolha) || escolha < 0 || escolha > 5) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_responder_quiz", { p_edicao: edicao, p_escolha: escolha });
  if (error) return { ok: false, motivo: error.message.includes("quiz_indisponivel") ? "nao_encontrada" : motivoDe(error.message) };
  const r = (data ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
  const escolhida = n(r.escolhida), correta = n(r.correta), respondidas = n(r.respondidas), acertos = n(r.acertos);
  if (escolhida === null || correta === null || respondidas === null || acertos === null || typeof r.acertou !== "boolean") return { ok: false, motivo: "indisponivel" };
  atualizar();
  return {
    ok: true, jaRespondida: r.ja_respondida === true, escolhida, correta, acertou: r.acertou,
    explicacao: r.explicacao == null ? null : textoLimpo(r.explicacao, 600),
    respondidas, acertos,
  };
}

// --- Editor (permissão avulsa ou admin; o banco confere em cada chamada) ---
export type ResultadoEditor = { ok: true; id: string } | { ok: false; motivo: Motivo };

export async function criarRascunho(entrada: { tipo: unknown; data: unknown; titulo: unknown }): Promise<ResultadoEditor> {
  await exigirMembro({ proxima: "/agenda/editor" });
  const { tipo, data, titulo } = entrada;
  if (!ehTipo(tipo) || !ehData(data)) return { ok: false, motivo: "invalido" };
  const t = typeof titulo === "string" ? titulo.trim() : "";
  if (t !== "" && textoLimpo(t, 160, { linha: true }) === null) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { data: id, error } = await supabase.rpc("agenda_criar_rascunho", { p_tipo: tipo, p_data: data, p_titulo: t === "" ? undefined : t });
  if (error || !ehUuidTexto(id)) return { ok: false, motivo: error ? motivoDe(error.message) : "indisponivel" };
  atualizar();
  return { ok: true, id };
}

export type ResultadoSalvar = { ok: true; linksDescartados: number } | { ok: false; motivo: Motivo };

export async function salvarRascunho(id: unknown, dados: unknown): Promise<ResultadoSalvar> {
  await exigirMembro({ proxima: "/agenda/editor" });
  if (!ehUuidTexto(id) || typeof dados !== "object" || dados === null || Array.isArray(dados)) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_salvar_rascunho", { p_id: id, p_dados: dados as never });
  if (error) return { ok: false, motivo: motivoDe(error.message) };
  const n = (data as Record<string, unknown> | null)?.links_descartados;
  return { ok: true, linksDescartados: typeof n === "number" && Number.isInteger(n) && n >= 0 ? n : 0 };
}

export type ResultadoPublicar = { ok: true; id: string; substituida: boolean } | { ok: false; motivo: Motivo };

export async function publicarEdicao(id: unknown, substituir: unknown): Promise<ResultadoPublicar> {
  await exigirMembro({ proxima: "/agenda/editor" });
  if (!ehUuidTexto(id)) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("agenda_publicar", { p_id: id, p_substituir: substituir === true });
  if (error) return { ok: false, motivo: motivoDe(error.message) };
  const r = (data ?? {}) as Record<string, unknown>;
  if (!ehUuidTexto(r.id)) return { ok: false, motivo: "indisponivel" };
  atualizar();
  return { ok: true, id: r.id, substituida: r.substituida === true };
}

export async function excluirEdicao(id: unknown): Promise<{ ok: boolean; motivo?: Motivo }> {
  await exigirMembro({ proxima: "/agenda/editor" });
  if (!ehUuidTexto(id)) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("agenda_excluir", { p_id: id });
  if (error) return { ok: false, motivo: motivoDe(error.message) };
  atualizar();
  return { ok: true };
}

/** Copia uma edição (por exemplo uma já publicada) para um rascunho novo da mesma data, para corrigir e substituir. */
export async function duplicarEdicao(id: unknown): Promise<ResultadoEditor> {
  await exigirMembro({ proxima: "/agenda/editor" });
  if (!ehUuidTexto(id)) return { ok: false, motivo: "invalido" };
  const origem = await obterParaEditor(id).catch(() => null);
  if (!origem) return { ok: false, motivo: "nao_encontrada" };
  const novo = await criarRascunho({ tipo: origem.tipo as TipoEdicao, data: origem.data, titulo: origem.tipo === "especial" ? origem.titulo : "" });
  if (!novo.ok) return novo;
  if (origem.fotos?.length) {
    const cliente = await criarClienteServidor();
    const { error } = await cliente.rpc("agenda_importar_fotos", { p_id: novo.id, p_origem: id });
    if (error) {
      await excluirEdicao(novo.id);
      return { ok: false, motivo: motivoDe(error.message) };
    }
  }
  // A cópia tem IDs próprios e já trouxe a seleção e as legendas na RPC.
  const salvo = await salvarRascunho(novo.id, { ...dadosDeEdicao(origem), fotos: undefined });
  if (!salvo.ok) {
    await excluirEdicao(novo.id);
    return salvo;
  }
  return novo;
}

// --- Administração das permissões (só admin com 2FA) ---
export async function concederEditor(usuarioBruto: unknown): Promise<{ ok: boolean; motivo?: "invalido" | "nao_encontrado" | "indisponivel" }> {
  await exigirMembro({ admin: true, proxima: "/admin/organizadores" });
  const usuario = typeof usuarioBruto === "string" ? normalizarUsuario(usuarioBruto.replace(/^@/, "")) : "";
  if (!usuarioValido(usuario)) return { ok: false, motivo: "invalido" };
  const supabase = await criarClienteServidor();
  const { data: alvo } = await supabase.from("perfil").select("id").eq("usuario", usuario).maybeSingle();
  if (!alvo || !ehUuidTexto(alvo.id)) return { ok: false, motivo: "nao_encontrado" };
  const { error } = await supabase.rpc("agenda_conceder_editor", { p_perfil: alvo.id });
  if (error) return { ok: false, motivo: error.message.includes("acao_nao_permitida") ? "nao_encontrado" : "indisponivel" };
  revalidatePath("/admin/organizadores");
  return { ok: true };
}

export async function revogarEditor(perfil: unknown): Promise<{ ok: boolean }> {
  await exigirMembro({ admin: true, proxima: "/admin/organizadores" });
  if (!ehUuidTexto(perfil)) return { ok: false };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("agenda_revogar_editor", { p_perfil: perfil });
  if (error) return { ok: false };
  revalidatePath("/admin/organizadores");
  return { ok: true };
}

// --- Leitura automática do PDF (49b) ---
// A Server Action é pública: confere permissão e limite no banco ANTES de ler o arquivo, valida o arquivo no servidor
// (assinatura, tamanho, conteúdo ativo) e só devolve mensagens curtas. O PDF não é guardado em lugar nenhum.
export type ResultadoLeituraPdf =
  | { ok: true; id: string; alertas: Alerta[]; resumo: ResumoLeitura; gravou: boolean }
  | { ok: false; motivo: Motivo | CodigoErroPdf; mensagem?: string };

export async function lerPdfEdicao(formulario: FormData): Promise<ResultadoLeituraPdf> {
  await exigirMembro({ proxima: "/agenda/editor" });
  const tipo = formulario.get("tipo");
  const data = formulario.get("data");
  const tituloBruto = formulario.get("titulo");
  const arquivo = formulario.get("arquivo");
  if (!ehTipo(tipo) || !ehData(data) || typeof tituloBruto !== "string" || !(arquivo instanceof File)) return { ok: false, motivo: "invalido" };
  const titulo = tituloBruto.trim();
  if (titulo !== "" && textoLimpo(titulo, 160, { linha: true }) === null) return { ok: false, motivo: "invalido" };
  if (tipo === "especial" && titulo === "") return { ok: false, motivo: "invalido" };
  if (arquivo.size === 0) return { ok: false, motivo: "arquivo_vazio", mensagem: MENSAGEM_ERRO_PDF.arquivo_vazio };
  if (arquivo.size > LIMITES_PDF.bytes) return { ok: false, motivo: "arquivo_grande", mensagem: MENSAGEM_ERRO_PDF.arquivo_grande };

  // Permissão de editor + no máximo 10 leituras por hora, com registro na auditoria (só o tamanho). Antes de qualquer leitura.
  const supabase = await criarClienteServidor();
  const { error: erroReserva } = await supabase.rpc("agenda_reservar_leitura_pdf", { p_bytes: arquivo.size });
  if (erroReserva) return { ok: false, motivo: motivoDe(erroReserva.message) };

  let leitura;
  try {
    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    // O nome do arquivo só serve para conferir a data; nunca é gravado nem registrado.
    leitura = await lerPdfAgenda(bytes, { tipo, dataEscolhida: data, nomeArquivo: arquivo.name.slice(0, 200), titulo });
  } catch (e) {
    const codigo: CodigoErroPdf = e instanceof ErroPdf ? e.codigo : "pdf_ilegivel";
    console.error("[agenda-pdf] leitura recusada:", codigo); // sem nome de arquivo, sem conteúdo
    return { ok: false, motivo: codigo, mensagem: MENSAGEM_ERRO_PDF[codigo] };
  }

  const novo = await criarRascunho({ tipo, data, titulo: leitura.estado.titulo });
  if (!novo.ok) return { ok: false, motivo: novo.motivo };
  const alertas = [...leitura.alertas];
  const salvo = await salvarRascunho(novo.id, dadosDeEstado(leitura.estado, tipo));
  if (!salvo.ok) {
    alertas.unshift({ nivel: "atencao", texto: "O banco recusou parte do conteúdo lido, então o rascunho foi criado vazio. Preencha na conferência." });
  } else if (salvo.linksDescartados > 0) {
    alertas.push({ nivel: "atencao", texto: `${salvo.linksDescartados} link${salvo.linksDescartados === 1 ? "" : "s"} não ${salvo.linksDescartados === 1 ? "é" : "são"} do Núcleo e foi descartado.` });
  }
  if (leitura.fotos?.length) {
    const gravadas = await supabase.rpc("agenda_importar_fotos", { p_id: novo.id, p_fotos: leitura.fotos })
      .then(({ data: n, error }) => error ? 0 : Number(n), () => 0);
    alertas.unshift(gravadas > 0
      ? { nivel: "info", texto: `${gravadas} imagem(ns) no rascunho. Selecione as fotos e escreva as legendas na conferência.` }
      : { nivel: "atencao", texto: "Não foi possível guardar as fotos. O rascunho foi mantido. Confira antes de publicar." });
  }
  atualizar();
  return { ok: true, id: novo.id, alertas, resumo: leitura.resumo, gravou: salvo.ok };
}
