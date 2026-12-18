"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ehUuid } from "@/features/interacoes/cursor";
import { exigirMembro } from "@/lib/sessao";
import { obterEnvSupabase } from "@/lib/supabase/env";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { textoCampo } from "@/lib/validacao";
import {
  LIMITE_DETALHE, MOTIVO_ADMIN_MAX, MOTIVO_ADMIN_MIN, ehAcaoMembro, ehMotivoDenuncia, ehTipoAlvo,
  type EstadoAdmin,
} from "./tipos";

// Server Actions são endpoints públicos: validam o formato aqui; permissão, limite e estado são do banco (RPC).
// Os erros do banco viram frases curtas; nunca devolvemos mensagem interna.

const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

// --- Denunciar (qualquer membro ativo) ---

export type ResultadoDenuncia = { ok: true } | { ok: false; motivo: "limite" | "propria" | "inexistente" | "invalido" | "indisponivel" };

export async function denunciar(tipo: unknown, alvo: unknown, motivo: unknown, detalhe: unknown): Promise<ResultadoDenuncia> {
  if (!ehTipoAlvo(tipo) || !ehUuid(alvo) || !ehMotivoDenuncia(motivo)) return { ok: false, motivo: "invalido" };
  if (detalhe !== undefined && detalhe !== null && typeof detalhe !== "string") return { ok: false, motivo: "invalido" };
  const texto = (detalhe ?? "").trim();
  if (Array.from(texto).length > LIMITE_DETALHE || CONTROLE.test(texto)) return { ok: false, motivo: "invalido" };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("denunciar", { p_tipo: tipo, p_alvo: alvo, p_motivo: motivo, p_detalhe: texto === "" ? undefined : texto });
  if (!error) return { ok: true };
  const m = error.message;
  if (m.includes("limite_denuncias")) return { ok: false, motivo: "limite" };
  if (m.includes("denuncia_propria")) return { ok: false, motivo: "propria" };
  if (m.includes("alvo_nao_encontrado")) return { ok: false, motivo: "inexistente" };
  if (m.includes("texto_invalido")) return { ok: false, motivo: "invalido" };
  return { ok: false, motivo: "indisponivel" };
}

// --- Administração ---

function motivoAdmin(fd: FormData): string | null {
  const t = textoCampo(fd, "motivo", 1000).trim();
  const n = Array.from(t).length;
  if (n < MOTIVO_ADMIN_MIN || n > MOTIVO_ADMIN_MAX || CONTROLE.test(t)) return null;
  return t;
}
const ERRO_MOTIVO = `Explique o motivo (de ${MOTIVO_ADMIN_MIN} a ${MOTIVO_ADMIN_MAX} caracteres). Ele fica no registro de auditoria.`;

function erroAdmin(msg: string): string {
  if (msg.includes("estado_invalido")) return "A situação da pessoa mudou. Atualize a página e confira.";
  if (msg.includes("acao_nao_permitida")) return "Essa ação não é permitida para esta conta (administradores e você mesmo ficam de fora).";
  if (msg.includes("perfil_nao_encontrado")) return "Pessoa não encontrada.";
  if (msg.includes("membro_anonimizado")) return "Esta conta já foi anonimizada e não pode ser reativada.";
  if (msg.includes("denuncia_nao_encontrada")) return "Denúncia não encontrada ou já resolvida.";
  if (msg.includes("post_nao_encontrado") || msg.includes("comentario_nao_encontrado")) return "O conteúdo não existe mais ou já foi removido.";
  if (msg.includes("recorte_indisponivel")) return "O recorte não está mais disponível (passou de 30 dias, foi apagado ou a denúncia é de outro tipo).";
  if (msg.includes("acao_invalida")) return "Essa decisão não combina com a ação escolhida.";
  if (msg.includes("motivo_invalido")) return ERRO_MOTIVO;
  if (msg.includes("arquivos_pendentes")) return "Ainda há arquivos desta pessoa no armazenamento. Tente de novo.";
  if (msg.includes("limite_acoes")) return "Muitos códigos gerados em pouco tempo. Aguarde um pouco.";
  if (msg.includes("sem_permissao")) return "Você não tem permissão para isso.";
  return "Não foi possível concluir agora. Tente de novo.";
}

export async function resolverDenuncia(_: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  await exigirMembro({ admin: true, proxima: "/admin/denuncias" });
  const id = textoCampo(fd, "id", 60);
  const decisao = textoCampo(fd, "decisao", 20);
  const acao = textoCampo(fd, "acao", 30);
  const motivo = motivoAdmin(fd);
  if (!ehUuid(id) || (decisao !== "procedente" && decisao !== "improcedente")) return { erro: "Dados inválidos. Atualize a página." };
  if (!["nenhuma", "remover_conteudo", "suspender_autor"].includes(acao)) return { erro: "Escolha uma ação válida." };
  if (!motivo) return { erro: ERRO_MOTIVO };

  const procedente = decisao === "procedente";
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_resolver_denuncia", {
    p_id: id, p_procedente: procedente, p_acao: procedente ? acao : "nenhuma", p_motivo: motivo,
  });
  if (error) return { erro: erroAdmin(error.message) };
  revalidatePath("/admin/denuncias");
  return { ok: "Denúncia resolvida." };
}

// Liga ou desliga a manutenção do site (flag no banco; ver lib/manutencao.ts). Só administrador com 2FA: o banco confere de novo.
export async function definirManutencao(_: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  await exigirMembro({ admin: true, proxima: "/admin/manutencao" });
  const quer = textoCampo(fd, "ativar", 2);
  if (quer !== "1" && quer !== "0") return { erro: "Dados inválidos. Atualize a página." };
  const motivo = motivoAdmin(fd);
  if (!motivo) return { erro: ERRO_MOTIVO };
  // Ligar tira o site do ar para todo mundo: exige a confirmação marcada (desligar não).
  if (quer === "1" && fd.get("confirmar") !== "on") return { erro: "Marque a confirmação para continuar." };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_definir_manutencao", { p_ativa: quer === "1", p_motivo: motivo });
  if (error) {
    if (error.message.includes("estado_invalido")) return { erro: "A manutenção já estava nesse estado. Atualize a página." };
    return { erro: erroAdmin(error.message) };
  }
  revalidatePath("/admin/manutencao");
  return { ok: quer === "1" ? "Manutenção ativada. Em até 10 segundos o site inteiro passa a mostrar a tela de atualização." : "Manutenção desativada. Em até 10 segundos o site volta ao normal." };
}

export async function moderarMembro(_: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  await exigirMembro({ admin: true, proxima: "/admin/membros" });
  const perfil = textoCampo(fd, "perfil", 60);
  const acao = textoCampo(fd, "acao", 20);
  const motivo = motivoAdmin(fd);
  if (!ehUuid(perfil) || !ehAcaoMembro(acao)) return { erro: "Dados inválidos. Atualize a página." };
  if (!motivo) return { erro: ERRO_MOTIVO };
  // Ações sem volta exigem a confirmação marcada; o banco continua sendo a barreira real.
  if ((acao === "anonimizar" || acao === "desativar") && fd.get("confirmar") !== "on") return { erro: "Marque a confirmação para continuar." };

  const rpc = { suspender: "admin_suspender", reativar: "admin_reativar", desativar: "admin_desativar", anonimizar: "admin_anonimizar" }[acao];
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc(rpc, { p_perfil: perfil, p_motivo: motivo });
  if (error) return { erro: erroAdmin(error.message) };
  revalidatePath("/admin/membros");
  revalidatePath("/admin/denuncias");
  return { ok: "Feito. A ação foi registrada na auditoria." };
}

// Libera a troca de senha de um membro: o banco gera o código de 6 dígitos (uso único, 30 min) e devolve uma vez só.
// O código nunca é gravado em texto nem vai para a auditoria; o admin passa ao membro por um canal que ele confie.
export async function liberarTrocaSenha(_: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  await exigirMembro({ admin: true, proxima: "/admin/membros" });
  const perfil = textoCampo(fd, "perfil", 60);
  const motivo = motivoAdmin(fd);
  if (!ehUuid(perfil)) return { erro: "Dados inválidos. Atualize a página." };
  if (!motivo) return { erro: ERRO_MOTIVO };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_liberar_troca_senha", { p_perfil: perfil, p_motivo: motivo });
  if (error) return { erro: erroAdmin(error.message) };
  if (typeof data !== "string" || !/^[0-9]{6}$/.test(data)) return { erro: "Não foi possível gerar o código. Tente de novo." };
  return { ok: "Código liberado e registrado na auditoria. Passe-o ao membro agora: vale 30 minutos e só uma vez.", codigo: data };
}

// Remove os arquivos do Storage pela API (o banco não apaga o arquivo físico) até a lista esvaziar.
// "estado": o banco recusou listar (conta não está desativada). "falha": algo deu errado; o chamador não conclui
// a exclusão (o banco também recusa: arquivos_pendentes).
async function esvaziarArquivos(supabase: Awaited<ReturnType<typeof criarClienteServidor>>, perfil: string): Promise<"ok" | "estado" | "falha"> {
  for (let rodada = 0; rodada < 60; rodada++) {
    const { data, error } = await supabase.rpc("listar_arquivos_membro", { p_perfil: perfil });
    if (error) return error.message.includes("estado_invalido") ? "estado" : "falha";
    // Cada linha é um arquivo de um dos baldes (posts ou instants).
    const linhas = (data ?? []) as Array<{ balde: string; caminho: string }>;
    if (linhas.length === 0) return "ok";
    for (const balde of ["posts", "instants"] as const) {
      const caminhos = linhas.filter((l) => l.balde === balde).map((l) => l.caminho);
      for (let i = 0; i < caminhos.length; i += 100) {
        const { error: e } = await supabase.storage.from(balde).remove(caminhos.slice(i, i + 100));
        if (e) return "falha";
      }
    }
  }
  return "falha";
}

export async function apagarMembro(_: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  await exigirMembro({ admin: true, proxima: "/admin/membros" });
  const perfil = textoCampo(fd, "perfil", 60);
  const motivo = motivoAdmin(fd);
  if (!ehUuid(perfil)) return { erro: "Dados inválidos. Atualize a página." };
  if (!motivo) return { erro: ERRO_MOTIVO };
  if (textoCampo(fd, "confirmacao", 20).trim() !== "APAGAR") return { erro: "Digite APAGAR para confirmar." };

  const supabase = await criarClienteServidor();
  // O banco só lista arquivos de conta desativada (estado_invalido): nada é removido de quem está ativo.
  const arquivos = await esvaziarArquivos(supabase, perfil);
  if (arquivos === "estado") return { erro: "Só é possível apagar uma conta de membro que já esteja desativada. Desative primeiro." };
  if (arquivos === "falha") return { erro: "Não foi possível remover os arquivos agora. Nada foi apagado; tente de novo." };
  const { error } = await supabase.rpc("admin_apagar_membro", { p_perfil: perfil, p_motivo: motivo });
  if (error) return { erro: erroAdmin(error.message) };
  revalidatePath("/admin/membros");
  revalidatePath("/admin/denuncias");
  return { ok: "Conta apagada por completo. Ficou apenas o registro de auditoria, sem dados pessoais." };
}

export async function removerComoAdmin(tipo: unknown, id: unknown, motivo: unknown): Promise<EstadoAdmin> {
  await exigirMembro({ admin: true });
  if ((tipo !== "post" && tipo !== "comentario") || !ehUuid(id) || typeof motivo !== "string") return { erro: "Dados inválidos." };
  const t = motivo.trim();
  const n = Array.from(t).length;
  if (n < MOTIVO_ADMIN_MIN || n > MOTIVO_ADMIN_MAX || CONTROLE.test(t)) return { erro: ERRO_MOTIVO };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc(tipo === "post" ? "admin_remover_post" : "admin_remover_comentario", { p_id: id, p_motivo: t });
  if (error) return { erro: erroAdmin(error.message) };
  revalidatePath("/admin/denuncias");
  return { ok: "Conteúdo removido e autor avisado." };
}

// --- Exclusão da própria conta (imediata, confirmada com a senha) ---

export async function excluirMinhaConta(_: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  const eu = await exigirMembro({ proxima: "/configuracoes" });
  if (eu.papel !== "membro") return { erro: "Contas de administrador não podem ser excluídas por aqui. Fale com o operador." };
  const senha = textoCampo(fd, "senha", 200);
  if (!senha) return { erro: "Digite sua senha para confirmar." };
  if (fd.get("confirmar") !== "on") return { erro: "Marque a confirmação para continuar." };

  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  const email = typeof claims?.claims?.email === "string" ? claims.claims.email : null;
  if (!email) return { erro: "Não foi possível confirmar sua identidade. Entre de novo e tente outra vez." };

  // A senha é conferida num cliente efêmero (sem cookies, sem persistência): não troca nem toca a sessão atual.
  const { url, chave } = obterEnvSupabase();
  const efemero = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { error: erroSenha } = await efemero.auth.signInWithPassword({ email, password: senha });
  if (erroSenha) return { erro: "Senha incorreta." };
  await efemero.auth.signOut({ scope: "local" }).catch(() => undefined);

  const { error: ini } = await supabase.rpc("iniciar_exclusao_conta");
  if (ini) return { erro: ini.message.includes("acao_nao_permitida") ? "Contas de administrador não podem ser excluídas por aqui." : "Não foi possível iniciar a exclusão. Tente de novo." };
  if ((await esvaziarArquivos(supabase, eu.id)) !== "ok") return { erro: "Não foi possível remover seus arquivos agora. Sua conta continua ativa; tente de novo." };
  const { error: fim } = await supabase.rpc("apagar_minha_conta");
  if (fim) return { erro: "Não foi possível concluir a exclusão. Tente de novo." };

  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/entrar?excluida=1");
}

// --- Admin: ler o recorte de uma mensagem denunciada (até 20 mensagens). A leitura é auditada no banco ANTES de o conteúdo voltar. ---
export type RecorteMensagem = { autor: string; criada_em: string; texto: string | null; denunciada: boolean };
export type ResultadoRecorte = { ok: true; recorte: RecorteMensagem[]; retidoAte: string } | { ok: false; indisponivel: boolean };

export async function verRecorteMensagem(denuncia: unknown): Promise<ResultadoRecorte> {
  await exigirMembro({ admin: true, proxima: "/admin/denuncias" });
  if (!ehUuid(denuncia)) return { ok: false, indisponivel: false };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("admin_ver_recorte_mensagem", { p_denuncia: denuncia });
  if (error) return { ok: false, indisponivel: error.message.includes("recorte_indisponivel") };
  const r = data as { denunciada?: number; retido_ate?: string; mensagens?: unknown } | null;
  if (!r || !Array.isArray(r.mensagens) || typeof r.retido_ate !== "string") return { ok: false, indisponivel: false };
  const recorte: RecorteMensagem[] = [];
  for (const m of r.mensagens.slice(0, 20)) {
    const o = m as { id?: unknown; autor?: unknown; criada_em?: unknown; texto?: unknown };
    if (typeof o.autor !== "string" || typeof o.criada_em !== "string") continue;
    recorte.push({
      autor: o.autor.slice(0, 40), criada_em: o.criada_em,
      texto: typeof o.texto === "string" ? o.texto.slice(0, 1000) : null,
      denunciada: o.id === r.denunciada,
    });
  }
  return { ok: true, recorte, retidoAte: r.retido_ate };
}
