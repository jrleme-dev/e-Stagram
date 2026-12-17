"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirMembro } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ehSetor } from "@/lib/setores";
import { codigoTotpValido, normalizarUsuario, textoCampo } from "@/lib/validacao";
import { processarAvatar } from "./foto";
import { contarPontos, LIMITE_BIO, LIMITE_CARGO_SETOR, LIMITE_NOME, type EstadoConfig, type ResultadoFoto } from "./config-tipos";

// Server Actions são endpoints públicos: validam formato e tamanho aqui; as regras (@usuario livre, troca a cada 30 dias,
// limites, quem pode o quê) são do banco. Erros viram frases fixas, nunca a mensagem interna.
const CONTROLE = /[\u0000-\u001F\u007F]/;

const ERROS_PERFIL: Record<string, string> = {
  nome_invalido: `O nome precisa ter de 1 a ${LIMITE_NOME} caracteres.`,
  bio_invalida: `A bio pode ter até ${LIMITE_BIO} caracteres.`,
  cargo_setor_invalido: `Cargo e setor podem ter até ${LIMITE_CARGO_SETOR} caracteres.`,
  usuario_formato: "O @usuario deve ter de 3 a 30 caracteres: letras minúsculas, números, _ e . (sem ponto no início, no fim ou repetido).",
  usuario_reservado: "Esse @usuario não está disponível.",
  usuario_indisponivel: "Esse @usuario não está disponível.",
  usuario_troca_recente: "O @usuario só pode ser trocado uma vez a cada 30 dias.",
  sem_permissao: "Sem permissão.",
};

export async function salvarPerfil(_: EstadoConfig, fd: FormData): Promise<EstadoConfig> {
  const eu = await exigirMembro({ proxima: "/configuracoes" });
  const nome = textoCampo(fd, "nome", 200).trim();
  const usuario = normalizarUsuario(textoCampo(fd, "usuario", 80));
  const bio = textoCampo(fd, "bio", 1000).trim();
  const cargo = textoCampo(fd, "cargo", 200).trim();
  const setor = textoCampo(fd, "setor", 200).trim();
  if (contarPontos(nome) < 1 || contarPontos(nome) > LIMITE_NOME || CONTROLE.test(nome)) return { erro: ERROS_PERFIL.nome_invalido };
  if (contarPontos(bio) > LIMITE_BIO || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(bio)) return { erro: ERROS_PERFIL.bio_invalida };
  if (contarPontos(cargo) > LIMITE_CARGO_SETOR || contarPontos(setor) > LIMITE_CARGO_SETOR || CONTROLE.test(cargo) || CONTROLE.test(setor)) {
    return { erro: ERROS_PERFIL.cargo_setor_invalido };
  }

  const supabase = await criarClienteServidor();
  // Setor: vazio, um da lista, ou o mesmo valor antigo que já está salvo (texto livre de antes da lista).
  if (setor && !ehSetor(setor)) {
    const { data: atual } = await supabase.from("perfil").select("setor").eq("id", eu.id).single();
    if (atual?.setor !== setor) return { erro: "Escolha um setor da lista." };
  }
  const { error } = await supabase.rpc("atualizar_perfil", { p_nome: nome, p_usuario: usuario, p_bio: bio, p_cargo: cargo, p_setor: setor });
  if (error) {
    const chave = Object.keys(ERROS_PERFIL).find((k) => error.message.includes(k));
    return { erro: chave ? ERROS_PERFIL[chave] : "Não foi possível salvar agora. Tente de novo." };
  }
  revalidatePath("/", "layout");
  return { ok: usuario !== eu.usuario ? "Perfil salvo. Seu novo @usuario já vale." : "Perfil salvo." };
}

// --- Foto ---
export async function enviarFoto(fd: FormData): Promise<ResultadoFoto> {
  const eu = await exigirMembro({ proxima: "/configuracoes" });
  const foto = fd.get("foto");
  if (!(foto instanceof File) || foto.size === 0) return { ok: false, motivo: "imagem" };
  const webp = await processarAvatar(Buffer.from(await foto.arrayBuffer()));
  if (!webp) return { ok: false, motivo: "imagem" };

  const supabase = await criarClienteServidor();
  // Nome novo a cada troca, gerado aqui: o do arquivo enviado nunca é usado.
  const caminho = `${eu.id}/${randomUUID()}.webp`;
  const { error: erroEnvio } = await supabase.storage.from("avatares").upload(caminho, webp, { contentType: "image/webp", upsert: false });
  if (erroEnvio) return { ok: false, motivo: "indisponivel" };
  const { data: antigo, error } = await supabase.rpc("definir_avatar", { p_path: caminho });
  if (error) {
    await supabase.storage.from("avatares").remove([caminho]);
    return { ok: false, motivo: error.message.includes("limite_acoes") ? "limite" : "indisponivel" };
  }
  // A foto antiga é apagada agora; se falhar, a limpeza automática a leva depois (nenhum perfil a usa mais).
  if (typeof antigo === "string" && antigo.startsWith(`${eu.id}/`)) await supabase.storage.from("avatares").remove([antigo]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removerFoto(): Promise<ResultadoFoto> {
  const eu = await exigirMembro({ proxima: "/configuracoes" });
  const supabase = await criarClienteServidor();
  const { data: antigo, error } = await supabase.rpc("remover_avatar");
  if (error) return { ok: false, motivo: error.message.includes("limite_acoes") ? "limite" : "indisponivel" };
  if (typeof antigo === "string" && antigo.startsWith(`${eu.id}/`)) await supabase.storage.from("avatares").remove([antigo]);
  revalidatePath("/", "layout");
  return { ok: true };
}

// --- Verificação em duas etapas (opcional para membros; obrigatória ao admin, que não desativa) ---
export async function desativarMfa(_: EstadoConfig, fd: FormData): Promise<EstadoConfig> {
  const eu = await exigirMembro({ proxima: "/configuracoes" });
  if (eu.papel === "admin") return { erro: "Contas de administrador exigem a verificação em duas etapas." };
  const codigo = textoCampo(fd, "codigo", 12).replace(/\s/g, "");
  if (!codigoTotpValido(codigo)) return { erro: "Digite os 6 dígitos do aplicativo." };

  const supabase = await criarClienteServidor();
  const { data: fatores } = await supabase.auth.mfa.listFactors();
  const fator = fatores?.totp?.[0];
  if (!fator) return { ok: "A verificação em duas etapas já está desligada." };
  // Exige um código novo (prova de que quem desliga tem o aplicativo), depois remove o fator.
  const { error: erroCodigo } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
  if (erroCodigo) return { erro: "Código inválido ou expirado. Confira o relógio do aparelho e tente de novo." };
  const { error } = await supabase.auth.mfa.unenroll({ factorId: fator.id });
  if (error) return { erro: "Não foi possível desligar agora. Tente de novo." };
  revalidatePath("/configuracoes");
  return { ok: "Verificação em duas etapas desligada." };
}
