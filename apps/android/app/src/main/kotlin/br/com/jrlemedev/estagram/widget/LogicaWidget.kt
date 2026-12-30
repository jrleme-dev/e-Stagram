package br.com.jrlemedev.estagram.widget

import br.com.jrlemedev.estagram.feed.Tempo
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.PostFeed
import kotlinx.serialization.Serializable
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Tipo da linha do widget. Aniversário não existe aqui de propósito: a data é só para seguidores mútuos (ticket 69). */
@Serializable
enum class TipoItem { POST, ENQUETE, EVENTO, AGENDA }

/** O mínimo que o widget guarda e mostra de um post (LGPD): sem imagem, sem id do autor, sem reações. */
@Serializable
data class ItemWidget(
    val id: String,
    val tipo: TipoItem,
    /** Nulo em evento e Agenda: no app esses cartões também não mostram autor. */
    val autor: String?,
    val texto: String,
    val criadoEm: String,
    val fotos: Int = 0,
)

/** Itens de uma aba, como estavam no servidor em [salvoEmMs]. */
data class WidgetSalvo(val itens: List<ItemWidget>, val salvoEmMs: Long)

/** Escolhas de um widget, presas à conta que as fez: outra conta no aparelho precisa configurar de novo. */
data class ConfigWidget(val usuarioId: String, val aba: AbaFeed = AbaFeed.GERAL, val ocultar: Boolean = false)

sealed interface EstadoWidget {
    /** Saiu, sessão expirada ou conta suspensa: o mesmo texto nos três casos, sem dizer o motivo. */
    data object Entrar : EstadoWidget
    data object Configurar : EstadoWidget
    /** Ainda não carregou ou a cópia passou de 24 horas. */
    data object Desatualizado : EstadoWidget
    data class Lista(val aba: AbaFeed, val linhas: List<LinhaWidget>, val atualizado: String) : EstadoWidget
}

/** Uma linha pronta para desenhar. [descricao] é a frase do leitor de tela. */
data class LinhaWidget(val id: String, val iniciaisDe: String?, val titulo: String, val quando: String, val texto: String?, val descricao: String)

/** Regras puras do widget do feed (ticket 71). */
object LogicaWidget {
    const val MAXIMO = 10
    const val VALIDADE_MS = 24L * 60 * 60 * 1000
    /** Bastam 2 linhas; o resto do texto nem sai do app para a tela inicial. */
    const val MAX_TEXTO = 140
    /** Intervalo mínimo entre dois pedidos de atualização (botão ou abertura do app). */
    const val INTERVALO_PEDIDO_MS = 60_000L

    private val ESPACOS = Regex("\\s+")
    private val HORA = DateTimeFormatter.ofPattern("HH:mm")
    private val DIA_HORA = DateTimeFormatter.ofPattern("dd/MM 'às' HH:mm")

    fun encurtar(texto: String): String {
        val t = texto.trim().replace(ESPACOS, " ")
        return if (t.codePointCount(0, t.length) <= MAX_TEXTO) t else t.substring(0, t.offsetByCodePoints(0, MAX_TEXTO)).trimEnd() + "…"
    }

    /** Converte a página do feed. Cartão de aniversário fica de fora antes do corte, para não tirar lugar de um post. */
    fun itens(posts: List<PostFeed>, enquetes: Set<String> = emptySet()): List<ItemWidget> =
        posts.filter { it.aniversario == null }.take(MAXIMO).map { p ->
            when {
                p.evento != null -> ItemWidget(p.id, TipoItem.EVENTO, null, encurtar((if (p.evento.estado == "ativo") "Evento: " else "Evento cancelado: ") + p.evento.titulo), p.criadoEm)
                p.agenda != null -> ItemWidget(p.id, TipoItem.AGENDA, null, encurtar("Agenda: " + p.agenda.titulo), p.criadoEm)
                p.enquete != null || p.id.lowercase() in enquetes -> ItemWidget(p.id, TipoItem.ENQUETE, p.autorNome, encurtar("Enquete: " + p.texto), p.criadoEm)
                else -> ItemWidget(p.id, TipoItem.POST, p.autorNome, encurtar(p.texto), p.criadoEm, p.imagens.size)
            }
        }

    /** "agora", "há 5 min" ou, depois de uma semana, "em 12/12/2026". */
    fun quando(iso: String, agora: Instant, zona: ZoneId = ZoneId.systemDefault()): String {
        val r = Tempo.relativo(iso, agora, zona)
        return when {
            r.isEmpty() || r == "agora" -> r
            '/' in r -> "em $r"
            else -> "há $r"
        }
    }

    /** "Atualizado às 14:30"; se foi em outro dia, com a data. */
    fun atualizado(salvoEmMs: Long, agora: Instant, zona: ZoneId = ZoneId.systemDefault()): String {
        val em = Instant.ofEpochMilli(salvoEmMs).atZone(zona)
        return if (em.toLocalDate() == agora.atZone(zona).toLocalDate()) "Atualizado às ${HORA.format(em)}" else "Atualizado em ${DIA_HORA.format(em)}"
    }

    fun linha(i: ItemWidget, ocultar: Boolean, agora: Instant, zona: ZoneId = ZoneId.systemDefault()): LinhaWidget {
        val quando = quando(i.criadoEm, agora, zona)
        val virgula = if (quando.isEmpty()) "" else ", $quando"
        if (ocultar) {
            val titulo = when (i.tipo) {
                TipoItem.EVENTO -> "Evento da empresa"
                TipoItem.AGENDA -> "Agenda publicada"
                else -> "${i.autor.orEmpty()} publicou"
            }
            return LinhaWidget(i.id, null, titulo, quando, null, titulo + virgula)
        }
        val fotos = when (i.fotos) { 0 -> null; 1 -> "1 foto"; else -> "${i.fotos} fotos" }
        val texto = listOfNotNull(fotos, i.texto.takeIf { it.isNotEmpty() }).joinToString(" · ")
        if (i.autor == null) return LinhaWidget(i.id, null, i.texto, quando, null, i.texto + virgula)
        return LinhaWidget(i.id, i.autor, i.autor, quando, texto.ifEmpty { null }, "${i.autor}$virgula" + if (texto.isEmpty()) "" else ": $texto")
    }

    fun estado(usuarioId: String?, semAcesso: Boolean, config: ConfigWidget?, salvo: WidgetSalvo?, agora: Instant, zona: ZoneId = ZoneId.systemDefault()): EstadoWidget = when {
        usuarioId == null || semAcesso -> EstadoWidget.Entrar
        config == null || config.usuarioId != usuarioId -> EstadoWidget.Configurar
        salvo == null || agora.toEpochMilli() - salvo.salvoEmMs !in 0..VALIDADE_MS -> EstadoWidget.Desatualizado
        else -> EstadoWidget.Lista(config.aba, salvo.itens.take(MAXIMO).map { linha(it, config.ocultar, agora, zona) }, atualizado(salvo.salvoEmMs, agora, zona))
    }
}
