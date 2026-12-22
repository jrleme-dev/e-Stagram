package br.com.jrlemedev.estagram.rede

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Linha da lista de conversas (função `listar_conversas`). Permissão e contadores são do banco. */
@Serializable
data class ConversaApp(
    @SerialName("conversa_id") val id: String,
    @SerialName("outro_id") val outroId: String? = null,
    @SerialName("outro_usuario") val usuario: String? = null,
    @SerialName("outro_nome") val nome: String? = null,
    @SerialName("outro_indisponivel") val indisponivel: Boolean = false,
    @SerialName("ultimo_texto") val ultimoTexto: String? = null,
    @SerialName("ultima_removida") val ultimaRemovida: Boolean = false,
    @SerialName("ultima_minha") val ultimaMinha: Boolean = false,
    @SerialName("ultima_em") val ultimaEm: String? = null,
    @SerialName("nao_lidas") val naoLidas: Int = 0,
    val silenciada: Boolean = false,
    @SerialName("pode_enviar") val podeEnviar: Boolean = false,
)

/** Pessoa com quem dá para começar uma conversa (seguimento mútuo; função `listar_contatos_mutuos`). */
@Serializable
data class ContatoApp(
    @SerialName("perfil_id") val id: String,
    val usuario: String,
    val nome: String,
)

/** Estado de uma conversa (função `estado_conversa`). `outroLidoAte` já vem filtrado pelas duas preferências de "visto". */
@Serializable
data class EstadoConversaApp(
    @SerialName("outro_id") val outroId: String? = null,
    @SerialName("outro_usuario") val usuario: String? = null,
    @SerialName("outro_nome") val nome: String? = null,
    @SerialName("outro_indisponivel") val indisponivel: Boolean = false,
    @SerialName("pode_enviar") val podeEnviar: Boolean = false,
    val silenciada: Boolean = false,
    @SerialName("nao_lidas") val naoLidas: Int = 0,
    @SerialName("outro_lido_ate") val outroLidoAte: Long? = null,
)

@Serializable
data class MensagemApp(
    val id: Long,
    val minha: Boolean = false,
    val texto: String? = null,
    @SerialName("resposta_a") val respostaA: Long? = null,
    @SerialName("resposta_texto") val respostaTexto: String? = null,
    @SerialName("resposta_removida") val respostaRemovida: Boolean = false,
    @SerialName("criada_em") val criadaEm: String,
    @SerialName("editada_em") val editadaEm: String? = null,
    @SerialName("removida_em") val removidaEm: String? = null,
    @SerialName("atualizada_em") val atualizadaEm: String = criadaEm,
    /** Só no app: ainda não confirmada pelo servidor (id negativo). */
    val pendente: Boolean = false,
)

@Serializable
data class BloqueadoApp(
    @SerialName("perfil_id") val id: String,
    val usuario: String,
    val nome: String,
)

/** Mensagens diretas e bloqueio. Quem pode falar com quem, os limites e os contadores ficam no banco. */
interface FonteMensagens {
    suspend fun conversas(): List<ConversaApp>
    suspend fun estadoConversa(conversa: String): EstadoConversaApp
    /** Página mais antiga (antes) ou só o novo/alterado (depois/desde). Sem filtro, as mais recentes (da nova para a antiga). */
    suspend fun mensagens(conversa: String, antes: Long?, depois: Long?, desde: String?, limite: Int): List<MensagemApp>
    suspend fun iniciarConversa(perfilId: String): String
    /** Quem se segue mutuamente com a pessoa (ativos, sem bloqueio), com busca opcional por nome ou @usuário. */
    suspend fun contatosMutuos(busca: String?): List<ContatoApp>
    suspend fun enviarMensagem(conversa: String, idCliente: String, texto: String, respostaA: Long?): Long
    suspend fun marcarLida(conversa: String, ate: Long)
    suspend fun mensagensNaoLidas(): Int
    suspend fun editarMensagem(id: Long, texto: String)
    suspend fun apagarMensagem(id: Long)
    suspend fun ocultarConversa(conversa: String)
    suspend fun silenciarConversa(conversa: String, silenciar: Boolean)
    suspend fun bloquear(perfilId: String)
    suspend fun desbloquear(perfilId: String)
    suspend fun bloqueados(): List<BloqueadoApp>
    suspend fun confirmarLeitura(): Boolean
    suspend fun definirConfirmarLeitura(ativo: Boolean)
    suspend fun denunciarMensagem(id: Long, motivo: MotivoDenuncia, detalhe: String?)
}
