package br.com.jrlemedev.estagram.rede

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

// Modelos da área Administração. Tudo aqui vem das funções admin_* do banco, que exigem administrador com 2FA (aal2):
// o app nunca decide permissão; sem 2FA o banco devolve 403 e a tela mostra uma mensagem fixa.

@Serializable
data class PedidoSenhaApp(
    @SerialName("perfil_id") val perfilId: String,
    val usuario: String,
    val nome: String,
    @SerialName("criado_em") val criadoEm: String,
)

@Serializable
data class MembroAdminApp(
    val id: String,
    val usuario: String,
    val nome: String,
    val email: String,
    val papel: String,
    val status: String,
    val anonimizado: Boolean = false,
    @SerialName("criado_em") val criadoEm: String,
    @SerialName("nome_ordem") val nomeOrdem: String,
    val posts: Int = 0,
    @SerialName("denuncias_abertas") val denunciasAbertas: Int = 0,
)

@Serializable
data class DenunciaAdminApp(
    val id: String,
    val tipo: String,
    val motivo: String,
    val detalhe: String? = null,
    val status: String,
    @SerialName("criada_em") val criadaEm: String,
    val denunciante: String? = null,
    @SerialName("alvo_id") val alvoId: String,
    @SerialName("alvo_perfil_id") val alvoPerfilId: String,
    @SerialName("alvo_usuario") val alvoUsuario: String,
    @SerialName("alvo_nome") val alvoNome: String,
    @SerialName("alvo_status") val alvoStatus: String,
    val trecho: String? = null,
    val removido: Boolean = false,
    @SerialName("post_id") val postId: String? = null,
    val abertas: Int = 0,
    @SerialName("resolvida_em") val resolvidaEm: String? = null,
    val resolucao: String? = null,
)

@Serializable
data class ConviteAdminApp(
    val id: String,
    /** Nulo no convite por link ainda não usado; depois do uso traz o e-mail de quem se cadastrou. */
    val email: String? = null,
    val papel: String = "membro",
    val cargo: String? = null,
    val setor: String? = null,
    @SerialName("usuario_reservado") val usuarioReservado: String? = null,
    @SerialName("criado_em") val criadoEm: String,
    @SerialName("expira_em") val expiraEm: String,
    val estado: String,
)

@Serializable
data class TicketAdminApp(
    val id: String,
    val tipo: String,
    val titulo: String,
    val descricao: String,
    val pagina: String? = null,
    val status: String,
    @SerialName("nota_admin") val notaAdmin: String? = null,
    @SerialName("criado_em") val criadoEm: String,
    @SerialName("autor_usuario") val autorUsuario: String,
    @SerialName("autor_nome") val autorNome: String,
)

@Serializable
data class RegistroAuditoriaApp(
    val id: Long,
    val ator: String? = null,
    val acao: String,
    @SerialName("alvo_tipo") val alvoTipo: String? = null,
    @SerialName("alvo_id") val alvoId: String? = null,
    val motivo: String? = null,
    @SerialName("criado_em") val criadoEm: String,
    /** Preenchido pelo app a partir do perfil do autor (quem já saiu fica sem @). */
    val atorUsuario: String? = null,
)

@Serializable
data class ManutencaoApp(
    val ativa: Boolean,
    @SerialName("alterado_em") val alteradoEm: String? = null,
    @SerialName("alterado_por_usuario") val alteradoPorUsuario: String? = null,
)

enum class AcaoMembroAdmin(val rpc: String, val rotulo: String, val texto: String, val perigosa: Boolean) {
    SUSPENDER("admin_suspender", "Suspender", "A pessoa perde o acesso agora e o conteúdo dela fica oculto. Dá para reativar depois.", false),
    REATIVAR("admin_reativar", "Reativar", "A pessoa volta a entrar e o conteúdo dela volta a aparecer.", false),
    DESATIVAR("admin_desativar", "Desativar", "Encerra a conta: sem acesso e conteúdo oculto. Dá para reativar, anonimizar ou apagar depois.", true),
    ANONIMIZAR("admin_anonimizar", "Anonimizar", "Apaga nome, @usuário, bio, cargo, foto e e-mail. Não dá para desfazer. Os posts e comentários continuam ocultos.", true),
}

@Serializable
data class MensagemRecorteApp(
    val id: Long = 0,
    val autor: String,
    @SerialName("criada_em") val criadaEm: String,
    val texto: String? = null,
)

/** Recorte (até 20 mensagens) de uma mensagem denunciada. Cada leitura fica na auditoria (o banco grava antes de devolver). */
@Serializable
data class RecorteMensagemApp(
    val denunciada: Long = 0,
    @SerialName("retido_ate") val retidoAte: String,
    val mensagens: List<MensagemRecorteApp> = emptyList(),
)

/** Funções de administração (admin_*, convites, tickets, manutenção). Permissão, limite e estado são do banco. */
interface FonteAdmin {
    suspend fun pedidosSenha(): List<PedidoSenhaApp>
    suspend fun listarMembros(busca: String, cursor: Pair<String, String>? = null): List<MembroAdminApp>
    suspend fun moderarMembro(acao: AcaoMembroAdmin, perfilId: String, motivo: String)
    /** Devolve o código de 6 dígitos (uso único, 30 min). Aparece uma vez; nunca é guardado no aparelho. */
    suspend fun liberarTrocaSenha(perfilId: String, motivo: String): String
    suspend fun listarDenuncias(status: String): List<DenunciaAdminApp>
    suspend fun resolverDenuncia(id: String, procedente: Boolean, acao: String, motivo: String)
    suspend fun lerRecorteMensagem(denunciaId: String): RecorteMensagemApp
    suspend fun listarConvites(): List<ConviteAdminApp>
    /** Devolve o token do convite (vira o link /convite/<token>). */
    suspend fun criarConvite(email: String?, cargo: String?, setor: String?, usuarioReservado: String?): String
    suspend fun reemitirConvite(id: String): String
    suspend fun revogarConvite(id: String)
    suspend fun listarTickets(status: String?): List<TicketAdminApp>
    suspend fun atualizarTicket(id: String, status: String, nota: String?)
    suspend fun auditoria(antesDoId: Long? = null): List<RegistroAuditoriaApp>
    suspend fun estadoManutencao(): ManutencaoApp
    suspend fun definirManutencao(ativa: Boolean, motivo: String)
}
