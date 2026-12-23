package br.com.jrlemedev.estagram.agenda

import br.com.jrlemedev.estagram.rede.OrganizadorApp
import java.text.Normalizer
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Regras puras do aviso da Agenda no feed (ticket 52). O banco cria o post sozinho quando uma edição é publicada;
 * o app só formata o que veio e monta o endereço da edição (a Agenda ainda não tem tela no app: abre no navegador).
 */
object LogicaAgenda {
    private val UUID = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", RegexOption.IGNORE_CASE)
    private val FORMATO = DateTimeFormatter.ofPattern("EEEE, d 'de' MMMM", Locale.forLanguageTag("pt-BR"))

    /** Endereço da edição no site, só se o id for um UUID e o site for https; senão null (o botão não abre nada). */
    fun urlDaEdicao(site: String, id: String): String? =
        if (UUID.matches(id) && site.startsWith("https://")) "${site.trimEnd('/')}/agenda/${id.lowercase()}" else null

    /** "quarta-feira, 23 de dezembro" a partir de AAAA-MM-DD; null se a data não for válida. */
    fun quando(dataIso: String): String? = runCatching { FORMATO.format(LocalDate.parse(dataIso)) }.getOrNull()

    fun titulo(tipo: String): String = if (tipo == "especial") "Nova Agenda Especial" else "Nova Agenda Diária"

    /** Frase do aviso: a Especial mostra o título da edição; a Diária diz de que dia é. */
    fun texto(tipo: String, dataIso: String, tituloEdicao: String): String {
        val dia = quando(dataIso)
        return if (tipo == "especial") (if (dia != null) "$tituloEdicao · $dia" else tituloEdicao)
        else if (dia != null) "Foi publicada a Agenda de $dia." else "Foi publicada uma nova Agenda."
    }
}

/** As duas permissões que a Administração concede além do papel de membro. */
enum class Permissao(val rotulo: String) {
    EVENTOS("Criar eventos"),
    AGENDA("Agenda diária"),
}

data class PessoaComPermissoes(
    val perfilId: String,
    val usuario: String,
    val nome: String,
    /** Quando cada permissão foi concedida (ISO, pode faltar); chave ausente = a pessoa não tem. */
    val desde: Map<Permissao, String?>,
)

object LogicaPermissoes {
    /** Junta as duas listas por pessoa e ordena por nome (sem acento nem caixa), depois por @usuário. */
    fun juntar(eventos: List<OrganizadorApp>, agenda: List<OrganizadorApp>): List<PessoaComPermissoes> {
        val mapa = LinkedHashMap<String, PessoaComPermissoes>()
        fun somar(lista: List<OrganizadorApp>, p: Permissao) {
            for (o in lista) {
                val atual = mapa[o.perfilId] ?: PessoaComPermissoes(o.perfilId, o.usuario, o.nome, emptyMap())
                mapa[o.perfilId] = atual.copy(desde = atual.desde + (p to o.concedidoEm))
            }
        }
        somar(eventos, Permissao.EVENTOS)
        somar(agenda, Permissao.AGENDA)
        return mapa.values.sortedWith(compareBy({ semAcento(it.nome) }, { it.usuario }))
    }

    private fun semAcento(s: String) = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase()
}
