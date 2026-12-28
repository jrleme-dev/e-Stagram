"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { obterEnvSupabase } from "@/lib/supabase/env";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { exigirMembro } from "@/lib/sessao";
import { lerData } from "@/features/aniversarios/tipos";
import { destinoSeguro } from "@/lib/rotas";
import { ehSetor } from "@/lib/setores";
import {
  VERSAO_DOCUMENTOS, codigoTotpValido, emailValido, identificadorDeLogin, nomeValido, normalizarEmail, normalizarUsuario,
  senhaValida, textoCampo, tokenRecuperacaoValido, usuarioValido,
} from "@/lib/validacao";
import { haSessaoDeRecuperacao } from "@/lib/recuperacao";
import type { EstadoForm } from "./estado";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function entrar(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const digitado = textoCampo(fd, "identificador", 254).trim();
  const senha = textoCampo(fd, "senha", 200);
  const proxima = destinoSeguro(textoCampo(fd, "proxima", 200));
  // Mesma mensagem para qualquer falha: não revela se o e-mail ou o @usuário existe.
  const generico = { erro: "E-mail, usuário ou senha incorretos.", campos: { identificador: digitado } };
  const id = identificadorDeLogin(digitado);
  if (!id || !senha) return generico;

  const supabase = await criarClienteServidor();
  let email = id.valor;
  if (id.tipo === "usuario") {
    // O banco só entrega o e-mail da conta a quem acerta a senha (nulo para qualquer outro caso); a entrada segue pelo Auth.
    const { data } = await supabase.rpc("email_do_login", { p_usuario: id.valor, p_senha: senha });
    if (typeof data !== "string" || !emailValido(data)) return generico;
    email = data;
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (error) {
    // O Auth só devolve este código depois de conferir a senha: quem vê a mensagem já provou que a conta é sua,
    // então não revela se um e-mail alheio existe.
    if (error.code === "email_not_confirmed") {
      return { erro: "Aguardando validação do e-mail. Abra a mensagem que enviamos para você e confirme o endereço antes de entrar.", campos: { identificador: digitado } };
    }
    return generico;
  }
  redirect(proxima);
}

export async function sair() {
  const supabase = await criarClienteServidor();
  // scope local: encerra só esta sessão, não as de outros aparelhos.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/entrar");
}

export async function cadastrar(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const token = textoCampo(fd, "token", 120);
  const nome = textoCampo(fd, "nome", 200).trim();
  const usuario = normalizarUsuario(fd.get("usuario"));
  const senha = textoCampo(fd, "senha", 200);
  const confirmacao = textoCampo(fd, "confirmacao", 200);
  const aceite = fd.get("aceite") === "on";
  const emailDigitado = normalizarEmail(fd.get("email"));
  const emailConfirmacao = normalizarEmail(fd.get("email_confirmacao"));
  // Aniversário (opcional, ticket 69): vazio = não informar; só um dos dois ou data impossível = erro. O banco valida de novo.
  const anivDia = textoCampo(fd, "aniversario_dia", 4).trim();
  const anivMes = textoCampo(fd, "aniversario_mes", 4).trim();
  const campos = { nome, usuario, email: emailDigitado, aniversario_dia: anivDia, aniversario_mes: anivMes };

  if (!nomeValido(nome)) return { erro: "Informe seu nome (até 60 caracteres).", campos };
  if (!usuarioValido(usuario)) {
    return { erro: "O @usuario deve ter de 3 a 30 caracteres: letras minúsculas, números, _ e ponto (sem ponto no início, no fim ou repetido).", campos };
  }
  const aniv = anivDia || anivMes ? lerData(anivMes, anivDia) : null;
  if ((anivDia || anivMes) && !aniv) return { erro: "Confira a data de aniversário: informe dia e mês de uma data que exista, ou deixe os dois em branco.", campos };
  if (!senhaValida(senha)) return { erro: "A senha deve ter pelo menos 8 caracteres.", campos };
  if (senha !== confirmacao) return { erro: "A confirmação da senha não confere.", campos };
  if (!aceite) return { erro: "Para criar a conta, aceite o termo de uso e o aviso de privacidade.", campos };

  const supabase = await criarClienteServidor();
  const { data: pre } = await supabase.rpc("pre_cadastro", { p_token: token, p_usuario: usuario });
  if (!pre?.valido) return { erro: "Este convite não é válido. Peça um novo ao operador.", campos };
  if (pre.usuario_motivo) return { erro: "Esse @usuario não está disponível. Escolha outro.", campos };

  // Convite antigo, preso a um e-mail: usa o e-mail do convite. Convite por link: o e-mail é o digitado (duas vezes, para não
  // queimar o link com erro de digitação). O gatilho do banco revalida tudo e o Auth ainda exige confirmar o e-mail.
  let email: string;
  if (typeof pre.email === "string" && pre.email !== "") {
    email = pre.email;
  } else {
    if (!emailValido(emailDigitado)) return { erro: "Informe um e-mail válido.", campos };
    if (emailDigitado !== emailConfirmacao) return { erro: "A confirmação do e-mail não confere.", campos };
    email = emailDigitado;
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password: senha,
    options: {
      data: {
        convite: token, usuario, nome, termo_uso: VERSAO_DOCUMENTOS, aviso_privacidade: VERSAO_DOCUMENTOS,
        // O gatilho do banco grava a data como aniversário e apaga estas duas chaves dos metadados.
        ...(aniv ? { aniversario_mes: String(aniv.mes), aniversario_dia: String(aniv.dia) } : {}),
      },
    },
  });
  if (error) {
    if (error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") {
      return { erro: "Muitas tentativas de cadastro em pouco tempo. Aguarde alguns minutos e tente de novo; se continuar, avise o operador.", campos };
    }
    if (error.code === "weak_password") return { erro: "Senha fraca demais. Use uma senha mais longa e menos comum.", campos };
    return { erro: "Não foi possível criar a conta. Confira os dados ou peça um novo convite.", campos };
  }
  // Sem sessão = o projeto exige confirmar o e-mail antes do primeiro acesso.
  if (!data.session) redirect("/entrar?criada=1&confirmar=1");
  redirect("/");
}

// --- 2FA (TOTP) ---

export async function iniciarMfa(): Promise<EstadoForm> {
  const supabase = await criarClienteServidor();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/entrar");

  const { data: fatores } = await supabase.auth.mfa.listFactors();
  if (fatores?.totp?.length) redirect("/"); // já tem fator verificado
  // Limpa tentativas anteriores não concluídas.
  for (const f of fatores?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "e-Stagram" });
  if (error || !data) return { erro: "Não foi possível iniciar a ativação. Tente novamente." };
  return { fatorId: data.id, qr: data.totp.qr_code, segredo: data.totp.secret };
}

export async function confirmarMfa(estado: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const fatorId = textoCampo(fd, "fatorId", 64);
  const codigo = textoCampo(fd, "codigo", 12).replace(/\s/g, "");
  const manter = { fatorId: estado.fatorId, qr: estado.qr, segredo: estado.segredo };
  if (!UUID.test(fatorId) || fatorId !== estado.fatorId) return { erro: "Sessão de ativação expirada. Recomece.", ...manter };
  if (!codigoTotpValido(codigo)) return { erro: "Digite os 6 dígitos do aplicativo.", ...manter };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fatorId, code: codigo });
  if (error) return { erro: "Código inválido ou expirado. Confira o relógio do aparelho e tente de novo.", ...manter };
  // "proxima" vem do formulário: só caminhos internos passam (sem open redirect).
  redirect(destinoSeguro(textoCampo(fd, "proxima", 200)));
}

export async function verificarMfa(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const codigo = textoCampo(fd, "codigo", 12).replace(/\s/g, "");
  const proxima = destinoSeguro(textoCampo(fd, "proxima", 200));
  if (!codigoTotpValido(codigo)) return { erro: "Digite os 6 dígitos do aplicativo." };

  const supabase = await criarClienteServidor();
  const { data: fatores } = await supabase.auth.mfa.listFactors();
  const fator = fatores?.totp?.[0];
  if (!fator) redirect("/");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
  if (error) return { erro: "Código inválido ou expirado." };
  redirect(proxima);
}

// --- Convites (admin) ---

const ERROS_CONVITE: Record<string, string> = {
  email_invalido: "E-mail inválido.",
  convite_aberto: "Já existe um convite aberto para esse e-mail. Revogue ou reemita o existente.",
  ja_cadastrado: "Esse e-mail já tem conta.",
  usuario_indisponivel: "Esse @usuario reservado não está disponível.",
  usuario_formato: "@usuario reservado em formato inválido.",
  usuario_reservado: "Esse @usuario é reservado pelo sistema.",
  limite_convites: "Limite diário de convites atingido. Tente amanhã.",
  sem_permissao: "Sem permissão.",
};

function mensagemConvite(mensagem: string | undefined): string {
  const chave = Object.keys(ERROS_CONVITE).find((k) => mensagem?.includes(k));
  return chave ? ERROS_CONVITE[chave] : "Não foi possível concluir. Tente novamente.";
}

export async function criarConvite(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  await exigirMembro({ admin: true, proxima: "/admin/convites" });
  const cargo = textoCampo(fd, "cargo", 80).trim();
  const setor = textoCampo(fd, "setor", 80).trim();
  const reservado = normalizarUsuario(fd.get("usuario"));
  const campos = { cargo, setor, usuario: reservado };
  if (setor && !ehSetor(setor)) return { erro: "Escolha um setor da lista.", campos };
  if (cargo.length > 60 || setor.length > 60) return { erro: "Cargo e setor aceitam até 60 caracteres.", campos };
  if (reservado && !usuarioValido(reservado)) return { erro: "@usuario reservado em formato inválido.", campos };

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("criar_convite", {
    p_email: null, p_cargo: cargo || null, p_setor: setor || null, p_usuario_reservado: reservado || null,
  });
  if (error) return { erro: mensagemConvite(error.message), campos };
  revalidatePath("/admin/convites");
  return { caminhoConvite: `/convite/${data.token}` };
}

export async function reemitirConvite(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  await exigirMembro({ admin: true, proxima: "/admin/convites" });
  const id = textoCampo(fd, "id", 64);
  if (!UUID.test(id)) return { erro: "Convite inválido." };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("reemitir_convite", { p_id: id });
  if (error) return { erro: mensagemConvite(error.message) };
  revalidatePath("/admin/convites");
  return { caminhoConvite: `/convite/${data.token}` };
}

export async function revogarConvite(fd: FormData): Promise<void> {
  await exigirMembro({ admin: true, proxima: "/admin/convites" });
  const id = textoCampo(fd, "id", 64);
  if (!UUID.test(id)) return;
  const supabase = await criarClienteServidor();
  await supabase.rpc("revogar_convite", { p_id: id, p_motivo: null });
  revalidatePath("/admin/convites");
}

// --- Recuperação de senha ---
// O app pede o e-mail (Supabase /auth/v1/recover); o modelo do e-mail aponta para /redefinir-senha?token_hash=...
// A página só mostra o formulário: o token é consumido aqui, no envio (assim leitores de link do e-mail não o gastam).

// A sessão atual veio de um código/link de recuperação recente? Serve para a 2ª tentativa depois de pedir o código 2FA,
// quando o código do e-mail já foi gasto, e para a troca feita direto depois de confirmar o código.
async function temSessaoDeRecuperacao(supabase: Awaited<ReturnType<typeof criarClienteServidor>>): Promise<boolean> {
  return haSessaoDeRecuperacao(supabase);
}

// "Esqueceu sua senha?": sem e-mail. O membro pede ajuda ao admin, que libera um código de 6 dígitos de uso único (30 min).
// Aqui o membro informa @usuário, código e a senha nova; a Edge Function "redefinir-senha" confere o código no banco e
// grava a senha. Resposta única para qualquer falha do código (não revela quem é membro).
export async function redefinirComCodigo(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const usuario = normalizarUsuario(fd.get("usuario"));
  const codigo = textoCampo(fd, "codigo", 12).replace(/\s/g, "");
  const senha = textoCampo(fd, "senha", 200);
  const confirmacao = textoCampo(fd, "confirmacao", 200);
  const campos = { usuario };
  if (!usuarioValido(usuario)) return { erro: "Informe o seu @usuário.", campos };
  if (!codigoTotpValido(codigo)) return { erro: "Digite o código de 6 dígitos que o administrador passou para você.", campos };
  if (!senhaValida(senha)) return { erro: "A senha deve ter de 8 a 72 caracteres.", campos };
  if (senha !== confirmacao) return { erro: "A confirmação da senha não confere.", campos };

  const { url, chave: chavePublicavel } = obterEnvSupabase();
  let resp: Response;
  try {
    resp = await fetch(`${url}/functions/v1/redefinir-senha`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: chavePublicavel },
      body: JSON.stringify({ usuario, codigo, senha }),
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
  } catch {
    return { erro: "Não foi possível falar com o servidor. Tente de novo.", campos };
  }
  if (resp.status === 422) return { erro: "Senha fraca demais. Use uma senha mais longa e menos comum.", campos };
  if (!resp.ok) {
    if (resp.status >= 500 || resp.status === 429) return { erro: "Não foi possível concluir agora. Tente de novo em instantes.", campos };
    return { erro: "Código inválido ou vencido. Peça um novo código ao administrador.", campos };
  }
  // Todas as sessões antigas já foram encerradas no banco; a pessoa entra com a senha nova.
  redirect("/entrar?senha_alterada=1");
}

// Avisa o administrador de que o membro quer a troca de senha liberada. Resposta SEMPRE igual (exista ou não a conta, haja
// ou não pedido aberto, passe ou não do limite): nada aqui revela quem é membro. Limites e dedupe são do banco (RPC anônima).
export async function pedirLiberacaoSenha(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const usuario = normalizarUsuario(fd.get("usuario"));
  if (!usuarioValido(usuario)) return { erro: "Informe o seu @usuário.", campos: { usuario } };
  const supabase = await criarClienteServidor();
  // O erro do banco é ignorado de propósito: a mensagem não pode diferenciar casos.
  await supabase.rpc("solicitar_troca_senha", { p_usuario: usuario });
  return { enviado: true, campos: { usuario } };
}

export async function redefinirSenha(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const token = textoCampo(fd, "token", 200).trim();
  const senha = textoCampo(fd, "senha", 200);
  const confirmacao = textoCampo(fd, "confirmacao", 200);
  const codigo = textoCampo(fd, "codigo", 12).replace(/\s/g, "");
  const invalido = { erro: "A confirmação venceu ou não é válida. Peça um novo código em \"Esqueceu sua senha?\" na tela de entrada." };

  // Sem token na URL, vale a sessão aberta ao confirmar o código do e-mail.
  const comToken = token !== "";
  if (comToken && !tokenRecuperacaoValido(token)) return invalido;
  if (!senhaValida(senha)) return { erro: "A senha deve ter de 8 a 72 caracteres." };
  if (senha !== confirmacao) return { erro: "A confirmação da senha não confere." };

  const supabase = await criarClienteServidor();
  if (!(await temSessaoDeRecuperacao(supabase))) {
    if (!comToken) return invalido;
    const { error } = await supabase.auth.verifyOtp({ token_hash: token, type: "recovery" });
    if (error) return invalido;
  }

  // Conta com 2FA: o Supabase só troca a senha com sessão aal2. O link do e-mail sozinho não basta.
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    if (!codigoTotpValido(codigo)) return { erro: "Sua conta usa 2FA. Digite o código de 6 dígitos do aplicativo.", pedeCodigo: true };
    const { data: fatores } = await supabase.auth.mfa.listFactors();
    const fator = fatores?.totp?.[0];
    if (!fator) return { erro: "Não foi possível validar o 2FA. Peça um novo link.", pedeCodigo: true };
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
    if (error) return { erro: "Código inválido ou expirado. Confira o relógio do aparelho.", pedeCodigo: true };
  }

  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) {
    if (error.code === "weak_password") return { erro: "Senha fraca demais. Use uma senha mais longa e menos comum." };
    if (error.code === "same_password") return { erro: "Escolha uma senha diferente da atual." };
    return { erro: "Não foi possível trocar a senha. Tente de novo ou peça um novo link." };
  }
  // Trocou a senha: derruba a sessão desta página e as de todos os aparelhos. Entra de novo com a senha nova.
  await supabase.auth.signOut({ scope: "global" });
  redirect("/entrar?senha_alterada=1");
}
