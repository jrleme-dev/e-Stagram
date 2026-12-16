package br.com.jrlemedev.estagram.post

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.rede.ComentarioApp
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FontePosts
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.rede.PerfilApp
import br.com.jrlemedev.estagram.sessao.Validacao
import br.com.jrlemedev.estagram.sessao.dePost
import br.com.jrlemedev.estagram.sessao.Mensagens
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

data class EstadoPost(
    val comentarios: List<ComentarioApp> = emptyList(),
    val proximo: CursorFeed? = null,
    val carregando: Boolean = false,
    val carregouUmaVez: Boolean = false,
    val enviando: Boolean = false,
    val erro: String? = null,
    val aviso: String? = null,
)

/**
 * Comentários de um post. [aoMudarContagem] avisa o feed (+1 ao comentar, -1 ao apagar) para o número da lista
 * acompanhar. Limites (500 caracteres, 10 comentários por minuto) são do banco; aqui só se evita enviar o óbvio.
 */
class PostViewModel(
    private val fonte: FontePosts,
    private val postId: String,
    private val eu: PerfilApp,
    private val aoMudarContagem: (Int) -> Unit,
    private val aoSessaoExpirar: () -> Unit,
    private val agoraIso: () -> String = { java.time.Instant.now().toString() },
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoPost())
    val estado: StateFlow<EstadoPost> = _estado.asStateFlow()

    init { carregar(null) }

    fun atualizar() = carregar(null)

    fun carregarMais() {
        val e = _estado.value
        val cursor = e.proximo ?: return
        if (!e.carregando) carregar(cursor)
    }

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    private fun carregar(cursor: CursorFeed?) {
        _estado.update { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val p = fonte.comentarios(postId, cursor)
                _estado.update { e ->
                    val base = if (cursor == null) emptyList() else e.comentarios
                    val vistos = base.mapTo(HashSet()) { it.id }
                    e.copy(
                        comentarios = base + p.comentarios.filter { it.id !in vistos },
                        proximo = p.proximo, carregando = false, carregouUmaVez = true,
                    )
                }
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(carregando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    /** Envia um comentário. [aoEnviar] roda só se o servidor aceitou (a tela limpa o campo). */
    fun comentar(bruto: String, aoEnviar: () -> Unit) {
        val texto = bruto.trim()
        if (_estado.value.enviando) return
        if (!Validacao.textoComentario(texto)) {
            _estado.update { it.copy(aviso = "Escreva de 1 a 500 caracteres, sem caracteres de controle.") }
            return
        }
        val id = UUID.randomUUID().toString()
        _estado.update { it.copy(enviando = true, aviso = null) }
        viewModelScope.launch {
            try {
                fonte.comentar(id, postId, texto)
                val novo = ComentarioApp(id, texto, agoraIso(), eu.id, eu.usuario, eu.nome, ehMeu = true)
                _estado.update { it.copy(comentarios = it.comentarios + novo, enviando = false) }
                aoMudarContagem(+1)
                aoEnviar()
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(enviando = false, aviso = Mensagens.dePost(e)) }
            }
        }
    }

    fun apagar(id: String) {
        viewModelScope.launch {
            try {
                fonte.removerComentario(id)
                _estado.update { e -> e.copy(comentarios = e.comentarios.filter { it.id != id }, aviso = "Comentário excluído.") }
                aoMudarContagem(-1)
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(aviso = Mensagens.dePost(e)) }
            }
        }
    }

    fun denunciarComentario(id: String, motivo: MotivoDenuncia, detalhe: String?, aoConcluir: () -> Unit) {
        val det = detalhe?.trim()?.takeIf { it.isNotEmpty() }
        if (det != null && (Validacao.pontos(det) > 300 || !Validacao.textoPost(det))) {
            _estado.update { it.copy(aviso = "Detalhe inválido: no máximo 300 caracteres.") }
            return
        }
        viewModelScope.launch {
            try {
                fonte.denunciar("comentario", id, motivo, det)
                _estado.update { it.copy(aviso = "Denúncia enviada. A administração vai analisar.") }
                aoConcluir()
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(aviso = Mensagens.dePost(e)) }
            }
        }
    }

    private fun expirou(e: ErroApi) {
        if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
    }
}
