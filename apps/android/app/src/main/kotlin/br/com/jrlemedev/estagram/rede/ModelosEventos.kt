package br.com.jrlemedev.estagram.rede

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Lembrete da própria pessoa num evento (nenhuma das duas opções ligada = sem lembrete). */
@Serializable
data class LembreteEvento(
    val vespera: Boolean = false,
    @SerialName("no_dia") val noDia: Boolean = false,
) {
    val ativo: Boolean get() = vespera || noDia
}

/** O evento dentro do post do feed Geral (`feed_posts.evento`). Tudo que vem do banco; o app só mostra. */
@Serializable
data class EventoNoFeed(
    val id: String,
    val titulo: String,
    val inicio: String,
    val fim: String? = null,
    @SerialName("termina_em") val terminaEm: String,
    @SerialName("dia_inteiro") val diaInteiro: Boolean = false,
    val local: String,
    val estado: String = "ativo",
    val trecho: String? = null,
    @SerialName("instante_vespera") val instanteVespera: String? = null,
    @SerialName("instante_no_dia") val instanteNoDia: String? = null,
    @SerialName("meu_lembrete") val meuLembrete: LembreteEvento? = null,
)

/** Linha da lista de eventos (`evento_listar`). */
@Serializable
data class ResumoEventoApp(
    val id: String,
    val titulo: String,
    val inicio: String,
    val fim: String? = null,
    @SerialName("termina_em") val terminaEm: String,
    @SerialName("dia_inteiro") val diaInteiro: Boolean = false,
    val local: String,
    val estado: String = "ativo",
    @SerialName("capa_path") val capaPath: String? = null,
    @SerialName("post_id") val postId: String? = null,
    val vespera: Boolean = false,
    @SerialName("no_dia") val noDia: Boolean = false,
    @SerialName("instante_vespera") val instanteVespera: String? = null,
    @SerialName("instante_no_dia") val instanteNoDia: String? = null,
    @SerialName("descricao_trecho") val trecho: String? = null,
) {
    val lembrete: LembreteEvento get() = LembreteEvento(vespera, noDia)
}

@Serializable
data class PessoaEvento(val id: String, val usuario: String, val nome: String)

/** Detalhe (`evento_obter`): o total de lembretes e o organizador só vêm por aqui. */
@Serializable
data class DetalheEventoApp(
    val id: String,
    val titulo: String,
    val descricao: String = "",
    val inicio: String,
    val fim: String? = null,
    @SerialName("dia_inteiro") val diaInteiro: Boolean = false,
    @SerialName("termina_em") val terminaEm: String,
    val local: String,
    val endereco: String? = null,
    val link: String? = null,
    val estado: String = "ativo",
    @SerialName("total_lembretes") val totalLembretes: Int = 0,
    @SerialName("post_id") val postId: String? = null,
    val capa: ImagemFeed? = null,
    @SerialName("criado_por") val criadoPor: PessoaEvento? = null,
    @SerialName("meu_lembrete") val meuLembrete: LembreteEvento? = null,
    @SerialName("pode_gerir") val podeGerir: Boolean = false,
    @SerialName("instante_vespera") val instanteVespera: String? = null,
    @SerialName("instante_no_dia") val instanteNoDia: String? = null,
)

@Serializable
data class RespostaLembrete(
    val vespera: Boolean = false,
    @SerialName("no_dia") val noDia: Boolean = false,
    val total: Int = 0,
)

@Serializable
data class OrganizadorApp(
    @SerialName("perfil_id") val perfilId: String,
    val usuario: String,
    val nome: String,
    @SerialName("concedido_em") val concedidoEm: String? = null,
)

enum class AbaEventos(val valorApi: String, val rotulo: String) {
    PROXIMOS("proximos", "Próximos"),
    PASSADOS("passados", "Passados"),
}

/** Campos do formulário já validados e convertidos (instantes em ISO UTC). Quem confere de verdade é o banco. */
data class DadosEvento(
    val titulo: String,
    val descricao: String,
    val inicio: String,
    val fim: String?,
    val diaInteiro: Boolean,
    val local: String,
    val link: String?,
    /** Texto vazio = sem endereço (na edição, remove); o banco entende `null` como "manter" (apps antigos). */
    val endereco: String = "",
)

/** Eventos da empresa. Permissão, limite, contador e horário dos lembretes são do banco; o app só pede e mostra. */
interface FonteEventos {
    suspend fun listarEventos(aba: AbaEventos): List<ResumoEventoApp>
    suspend fun obterEvento(id: String): DetalheEventoApp
    suspend fun lembrarEvento(id: String, vespera: Boolean, noDia: Boolean): RespostaLembrete
    suspend fun souOrganizador(): Boolean
    /** Cria o evento (e o post dele no feed). Devolve o id do evento. A capa sobe antes e é apagada se o banco recusar. */
    suspend fun criarEvento(dados: DadosEvento, capa: ImagemParaPublicar?): String
    suspend fun editarEvento(id: String, postId: String?, capaAtual: String?, dados: DadosEvento, capa: ImagemParaPublicar?, removerCapa: Boolean)
    suspend fun cancelarEvento(id: String, motivo: String?)
    /** Só administrador (com 2FA); o motivo é obrigatório e vai para a auditoria. */
    suspend fun removerEvento(id: String, motivo: String)
    suspend fun listarOrganizadores(): List<OrganizadorApp>
    suspend fun concederOrganizador(usuario: String)
    suspend fun revogarOrganizador(perfilId: String)
    /** Quem pode publicar a Agenda (mesma tela de Organizadores). Só administrador com 2FA; o banco confere e audita. */
    suspend fun listarEditoresAgenda(): List<OrganizadorApp>
    suspend fun concederEditorAgenda(usuario: String)
    suspend fun revogarEditorAgenda(perfilId: String)
}
