package br.com.jrlemedev.estagram.feed

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.Mensagens
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class EstadoAba(
    val posts: List<PostFeed> = emptyList(),
    val proximo: CursorFeed? = null,
    val carregando: Boolean = false,
    val carregouUmaVez: Boolean = false,
    val erro: String? = null,
)

data class EstadoFeed(val aba: AbaFeed = AbaFeed.SEGUINDO, val abas: Map<AbaFeed, EstadoAba> = emptyMap()) {
    val atual get() = abas[aba] ?: EstadoAba()
}

class FeedViewModel(private val api: SupabaseApi, private val aoSessaoExpirar: () -> Unit) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoFeed())
    val estado: StateFlow<EstadoFeed> = _estado.asStateFlow()

    init { carregarPrimeira(AbaFeed.SEGUINDO) }

    fun trocarAba(aba: AbaFeed) {
        _estado.update { it.copy(aba = aba) }
        if (_estado.value.atual.carregouUmaVez.not() && !_estado.value.atual.carregando) carregarPrimeira(aba)
    }

    fun atualizar() = carregarPrimeira(_estado.value.aba)

    fun carregarMais() {
        val aba = _estado.value.aba
        val a = _estado.value.atual
        val cursor = a.proximo ?: return
        if (a.carregando) return
        buscar(aba, cursor, substituir = false)
    }

    private fun carregarPrimeira(aba: AbaFeed) = buscar(aba, null, substituir = true)

    private fun buscar(aba: AbaFeed, cursor: CursorFeed?, substituir: Boolean) {
        mudar(aba) { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val pagina = api.feed(aba, cursor)
                mudar(aba) {
                    // Sem repetir post: a lista pode ter mudado entre uma página e outra.
                    val base = if (substituir) emptyList() else it.posts
                    val vistos = base.mapTo(HashSet()) { p -> p.id }
                    it.copy(
                        posts = base + pagina.posts.filter { p -> p.id !in vistos },
                        proximo = pagina.proximo,
                        carregando = false,
                        carregouUmaVez = true,
                    )
                }
            } catch (e: ErroApi) {
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
                mudar(aba) { it.copy(carregando = false, erro = Mensagens.de(e)) }
            }
        }
    }

    private fun mudar(aba: AbaFeed, f: (EstadoAba) -> EstadoAba) {
        _estado.update { e -> e.copy(abas = e.abas + (aba to f(e.abas[aba] ?: EstadoAba()))) }
    }
}
