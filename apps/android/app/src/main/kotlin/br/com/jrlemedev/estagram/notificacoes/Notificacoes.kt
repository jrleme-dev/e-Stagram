package br.com.jrlemedev.estagram.notificacoes

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteNotificacoes
import br.com.jrlemedev.estagram.rede.NotificacaoApp
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.dePost
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** O que fazer ao tocar numa notificação. */
sealed interface DestinoNotificacao {
    data class Perfil(val usuario: String) : DestinoNotificacao
    data class Post(val postId: String) : DestinoNotificacao
    data object Instants : DestinoNotificacao
    /** Lembrete ou aviso de um evento: abre o detalhe (o banco confere o acesso ao carregar). */
    data class Evento(val eventoId: String) : DestinoNotificacao
    /** Pedido de troca de senha (só admin recebe): abre a Administração já buscando a pessoa. */
    data class Administracao(val usuario: String) : DestinoNotificacao
    data object Nenhum : DestinoNotificacao
}

/** Texto pronto para mostrar: a frase é montada aqui com lista fixa; o texto do usuário só entra como trecho puro. */
data class ResumoNotificacao(val frase: String, val trecho: String?, val destino: DestinoNotificacao)

object TextoNotificacao {
    private val REACOES = mapOf(
        "coracao" to ("❤️" to "Coração"), "riso" to ("😂" to "Riso"), "surpresa" to ("😮" to "Surpresa"),
        "triste" to ("😢" to "Tristeza"), "joia" to ("👍" to "Joia"), "fogo" to ("🔥" to "Fogo"),
    )
    private val USUARIO = Regex("^[a-z0-9_.]{3,30}$")
    private val ID = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    private val CONTROLE = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]")

    fun montar(n: NotificacaoApp): ResumoNotificacao {
        val ator = n.atorNome?.let { nome -> if (n.atorUsuario != null) "$nome (@${n.atorUsuario})" else nome } ?: "Uma conta removida"
        val perfil = n.atorUsuario?.takeIf { USUARIO.matches(it) }?.let { DestinoNotificacao.Perfil(it) } ?: DestinoNotificacao.Nenhum
        val post = n.postId?.takeIf { ID.matches(it) }?.let { DestinoNotificacao.Post(it) } ?: DestinoNotificacao.Nenhum
        val outros = n.qtd - 1
        return when (n.tipo) {
            "seguidor" -> ResumoNotificacao("$ator começou a seguir você", null, perfil)
            "curtida" -> ResumoNotificacao(
                if (n.qtd > 1) "$ator e mais $outros ${if (outros == 1) "pessoa" else "pessoas"} curtiram seu post" else "$ator curtiu seu post",
                limpar(n.postTrecho), post,
            )
            "comentario" -> ResumoNotificacao("$ator comentou no seu post", limpar(n.comentarioTrecho), post)
            "resposta" -> ResumoNotificacao("$ator respondeu ao seu comentário", limpar(n.comentarioTrecho), post)
            "mencao" ->
                if (n.comentarioTrecho != null) ResumoNotificacao("$ator marcou você em um comentário", limpar(n.comentarioTrecho), post)
                else ResumoNotificacao("$ator marcou você em um post", limpar(n.postTrecho), post)
            "aniversario" -> ResumoNotificacao(limpar(n.texto) ?: "Hoje é aniversário de alguém que você segue", null, post)
            "evento" -> ResumoNotificacao(
                limpar(n.texto) ?: "Aviso de evento", null,
                n.eventoId?.takeIf { ID.matches(it) }?.let { DestinoNotificacao.Evento(it) } ?: DestinoNotificacao.Nenhum,
            )
            "instant" -> ResumoNotificacao(if (n.qtd > 1) "$ator enviou ${n.qtd} Instants para você" else "$ator enviou um Instant para você", null, DestinoNotificacao.Instants)
            "reacao_instant" -> {
                val r = REACOES[n.texto]
                ResumoNotificacao(if (r != null) "$ator reagiu ao seu Instant: ${r.first} (${r.second})" else "$ator reagiu ao seu Instant", null, DestinoNotificacao.Instants)
            }
            // 'moderacao' com autor é o pedido de troca de senha que chega ao admin; sem autor é aviso de moderação ao autor.
            "moderacao" ->
                if (n.atorUsuario != null && USUARIO.matches(n.atorUsuario))
                    ResumoNotificacao("$ator pediu a liberação da troca de senha", null, DestinoNotificacao.Administracao(n.atorUsuario))
                else ResumoNotificacao(limpar(n.texto) ?: "Aviso da administração", null, post)
            else -> ResumoNotificacao(limpar(n.texto) ?: "Aviso da administração", null, post)
        }
    }

    private fun limpar(t: String?): String? = t?.replace(CONTROLE, " ")?.trim()?.takeIf { it.isNotEmpty() }
}

data class EstadoNotificacoes(
    val itens: List<NotificacaoApp> = emptyList(),
    val proximo: CursorFeed? = null,
    val carregando: Boolean = false,
    val carregouUmaVez: Boolean = false,
    val erro: String? = null,
    val naoLidas: Int = 0,
    val aviso: String? = null,
)

class NotificacoesViewModel(
    private val fonte: FonteNotificacoes,
    private val aoSessaoExpirar: () -> Unit,
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoNotificacoes())
    val estado: StateFlow<EstadoNotificacoes> = _estado.asStateFlow()

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    /** Só o número do selo da barra inferior (barato; falha em silêncio). */
    fun atualizarContador() {
        viewModelScope.launch {
            try { val n = fonte.naoLidas(); _estado.update { it.copy(naoLidas = n) } }
            catch (e: ErroApi) { if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar() }
        }
    }

    fun atualizar() = carregar(null, substituir = true)

    fun carregarMais() {
        val e = _estado.value
        val c = e.proximo ?: return
        if (e.carregando) return
        carregar(c, substituir = false)
    }

    private fun carregar(cursor: CursorFeed?, substituir: Boolean) {
        _estado.update { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val pagina = fonte.listarNotificacoes(cursor)
                _estado.update { e ->
                    val base = if (substituir) emptyList() else e.itens
                    val vistos = base.mapTo(HashSet()) { it.id }
                    e.copy(itens = base + pagina.itens.filter { it.id !in vistos }, proximo = pagina.proximo, carregando = false, carregouUmaVez = true)
                }
                if (substituir) atualizarContador()
            } catch (e: ErroApi) {
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA || e.tipo == ErroApi.Tipo.SEM_PERMISSAO) aoSessaoExpirar()
                _estado.update { it.copy(carregando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    /** Marca tudo como lido: a tela muda na hora e a falha desfaz. */
    fun marcarTodasLidas() {
        val antes = _estado.value
        if (antes.naoLidas == 0 && antes.itens.none { !it.lida }) return
        _estado.update { e -> e.copy(itens = e.itens.map { it.copy(lida = true) }, naoLidas = 0) }
        viewModelScope.launch {
            try { fonte.marcarTodasLidas() }
            catch (e: ErroApi) {
                _estado.update { it.copy(itens = antes.itens, naoLidas = antes.naoLidas, aviso = Mensagens.dePost(e)) }
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
            }
        }
    }
}
