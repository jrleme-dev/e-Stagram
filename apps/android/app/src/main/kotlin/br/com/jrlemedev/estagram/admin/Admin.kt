package br.com.jrlemedev.estagram.admin

import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.sessao.Mensagens

/** Regras de formato da Administração. O banco confere tudo de novo; aqui só se evita mandar lixo. */
object ValidacaoAdmin {
    const val MOTIVO_MIN = 3
    const val MOTIVO_MAX = 300
    private val CONTROLE = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]")
    private val EMAIL = Regex("^[^\\s@]{1,64}@[^\\s@]{1,200}\\.[^\\s@]{2,}$")
    private val USUARIO = Regex("^[a-z0-9_.]{3,30}$")

    fun motivoOk(m: String): Boolean {
        val t = m.trim()
        val n = t.codePointCount(0, t.length)
        return n in MOTIVO_MIN..MOTIVO_MAX && !CONTROLE.containsMatchIn(t)
    }

    fun emailOk(e: String) = e.trim().length <= 254 && EMAIL.matches(e.trim())

    /** Vazio é permitido (sem @usuário reservado); senão, o mesmo formato do cadastro. */
    fun usuarioReservadoOk(u: String) = u.isEmpty() || USUARIO.matches(u)

    const val ERRO_MOTIVO = "Explique o motivo (de 3 a 300 caracteres). Ele fica no registro de auditoria."
}

/** Rótulos fixos (nada do servidor vira rótulo). */
object RotulosAdmin {
    val STATUS_MEMBRO = mapOf("ativo" to "Ativo", "suspenso" to "Suspenso", "desativado" to "Desativado")
    val MOTIVO_DENUNCIA = mapOf(
        "spam" to "Spam ou propaganda", "assedio" to "Assédio ou ofensa", "conteudo_improprio" to "Conteúdo impróprio",
        "dados_pessoais" to "Expõe dados pessoais", "outro" to "Outro motivo",
    )
    val ALVO = mapOf("post" to "Post", "comentario" to "Comentário", "perfil" to "Perfil", "instant" to "Instant", "mensagem" to "Mensagem")
    val ESTADO_CONVITE = mapOf("aberto" to "Aberto", "usado" to "Usado", "revogado" to "Revogado", "expirado" to "Expirado")
    val TIPO_TICKET = mapOf("sugestao" to "Sugestão", "bug" to "Problema")
    val STATUS_TICKET = listOf("aberto" to "Aberto", "em_analise" to "Em análise", "resolvido" to "Resolvido", "descartado" to "Descartado")
    val ACAO_DENUNCIA = listOf("nenhuma" to "Só registrar", "remover_conteudo" to "Remover o conteúdo", "suspender_autor" to "Suspender o autor")
    val ACAO_AUDITORIA = mapOf(
        "troca_senha_liberada" to "Liberou a troca de senha", "senha_redefinida_por_codigo" to "Senha redefinida com código",
        "manutencao_ativada" to "Ligou a manutenção", "manutencao_desativada" to "Desligou a manutenção",
        "ticket_atualizado" to "Atualizou um ticket",
    )

    fun status(v: String) = STATUS_MEMBRO[v] ?: "—"
    fun estadoConvite(v: String) = ESTADO_CONVITE[v] ?: "—"
    fun acaoAuditoria(v: String) = ACAO_AUDITORIA[v] ?: v.filter { it.isLetterOrDigit() || it == '_' }.take(60).replace('_', ' ')
}

/** Mensagens fixas para erros da Administração. Nunca mostram texto vindo do servidor. */
fun Mensagens.deAdmin(e: ErroApi): String = when {
    e.tipo == ErroApi.Tipo.SEM_PERMISSAO -> "Você não tem permissão para isso. A administração exige a verificação em duas etapas."
    e.codigo == "estado_invalido" -> "A situação da pessoa mudou. Atualize a lista e confira."
    e.codigo == "acao_nao_permitida" -> "Essa ação não é permitida para esta conta (administradores e você mesmo ficam de fora)."
    e.codigo == "perfil_nao_encontrado" -> "Pessoa não encontrada."
    e.codigo == "membro_anonimizado" -> "Esta conta já foi anonimizada e não pode ser reativada."
    e.codigo == "denuncia_nao_encontrada" -> "Denúncia não encontrada ou já resolvida."
    e.codigo == "post_nao_encontrado" || e.codigo == "comentario_nao_encontrado" -> "O conteúdo não existe mais ou já foi removido."
    e.codigo == "recorte_indisponivel" -> "O recorte não está mais disponível (expirou ou foi apagado)."
    e.codigo == "acao_invalida" -> "Essa decisão não combina com a ação escolhida."
    e.codigo == "motivo_invalido" -> ValidacaoAdmin.ERRO_MOTIVO
    e.codigo == "limite_acoes" -> "Muitas ações em pouco tempo. Aguarde um pouco."
    e.codigo == "email_invalido" -> "E-mail inválido."
    e.codigo == "convite_aberto" -> "Já existe um convite aberto para esse e-mail. Revogue ou reemita o existente."
    e.codigo == "ja_cadastrado" -> "Esse e-mail já tem conta."
    e.codigo == "usuario_indisponivel" || e.codigo == "usuario_reservado" -> "Esse @usuário reservado não está disponível."
    e.codigo == "usuario_formato" -> "@usuário reservado em formato inválido."
    e.codigo == "limite_convites" -> "Limite diário de convites atingido. Tente amanhã."
    else -> de(e)
}
