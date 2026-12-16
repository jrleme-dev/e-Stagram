package br.com.jrlemedev.estagram.pessoas

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.rede.CursorPessoas
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FontePessoas
import br.com.jrlemedev.estagram.rede.PaginaPessoas
import br.com.jrlemedev.estagram.rede.PerfilCompleto
import br.com.jrlemedev.estagram.rede.PessoaApp
import br.com.jrlemedev.estagram.rede.TipoLista
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.dePost
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** De onde vem a lista de pessoas. */
sealed interface OrigemPessoas {
    data object Diretorio : OrigemPessoas
    data class Seguidores(val perfilId: String) : OrigemPessoas
    data class Seguindo(val perfilId: String) : OrigemPessoas
}

data class EstadoPessoas(
    val consulta: String = "",
    val pessoas: List<PessoaApp> = emptyList(),
    val proximo: CursorPessoas? = null,
    val carregando: Boolean = false,
    val carregouUmaVez: Boolean = false,
    val erro: String? = null,
    val aviso: String? = null,
)

/** Diretório de pessoas (com busca) e listas de seguidores/seguindo, com seguir e deixar de seguir. */
class ListaPessoasViewModel(
    private val fonte: FontePessoas,
    private val origem: OrigemPessoas,
    private val aoSessaoExpirar: () -> Unit,
    private val espera: suspend (Long) -> Unit = { delay(it) },
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoPessoas())
    val estado: StateFlow<EstadoPessoas> = _estado.asStateFlow()
    private var job: Job? = null
    private val ocupados = HashSet<String>()

    init { carregar(null, substituir = true) }

    fun mudarConsulta(texto: String) {
        if (origem != OrigemPessoas.Diretorio) return
        val q = texto.take(40)
        _estado.update { it.copy(consulta = q) }
        job?.cancel()
        job = viewModelScope.launch { espera(300); carregar(null, substituir = true) }
    }

    fun recarregar() { job?.cancel(); carregar(null, substituir = true) }

    fun carregarMais() {
        val e = _estado.value
        val cursor = e.proximo ?: return
        if (e.carregando) return
        carregar(cursor, substituir = false)
    }

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    private fun carregar(cursor: CursorPessoas?, substituir: Boolean) {
        val consulta = _estado.value.consulta
        _estado.update { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val pagina: PaginaPessoas = when (origem) {
                    OrigemPessoas.Diretorio -> fonte.buscarPessoas(consulta, cursor)
                    is OrigemPessoas.Seguidores -> fonte.listarSeguidores(origem.perfilId, TipoLista.SEGUIDORES, cursor)
                    is OrigemPessoas.Seguindo -> fonte.listarSeguidores(origem.perfilId, TipoLista.SEGUINDO, cursor)
                }
                _estado.update { e ->
                    if (e.consulta != consulta) return@update e // a pessoa já digitou outra coisa
                    val base = if (substituir) emptyList() else e.pessoas
                    val vistos = base.mapTo(HashSet()) { it.id }
                    e.copy(pessoas = base + pagina.pessoas.filter { it.id !in vistos }, proximo = pagina.proximo, carregando = false, carregouUmaVez = true)
                }
            } catch (e: ErroApi) {
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA || e.tipo == ErroApi.Tipo.SEM_PERMISSAO) aoSessaoExpirar()
                _estado.update { it.copy(carregando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    /** Seguir/deixar de seguir com resposta imediata; a falha desfaz. */
    fun alternarSeguir(id: String) {
        val p = _estado.value.pessoas.firstOrNull { it.id == id } ?: return
        if (p.ehEu || !ocupados.add(id)) return
        val queria = !p.euSigo
        marcar(id, queria)
        viewModelScope.launch {
            try { if (queria) fonte.seguir(id) else fonte.deixarDeSeguir(id) }
            catch (e: ErroApi) {
                marcar(id, !queria)
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
                _estado.update { it.copy(aviso = Mensagens.dePost(e)) }
            } finally { ocupados.remove(id) }
        }
    }

    private fun marcar(id: String, sigo: Boolean) =
        _estado.update { e -> e.copy(pessoas = e.pessoas.map { if (it.id == id) it.copy(euSigo = sigo) else it }) }
}

data class EstadoPerfil(
    val carregando: Boolean = true,
    val perfil: PerfilCompleto? = null,
    val naoEncontrado: Boolean = false,
    val erro: String? = null,
    val aviso: String? = null,
)

class PerfilViewModel(
    private val fonte: FontePessoas,
    private val usuario: String,
    private val meuId: String,
    private val aoSessaoExpirar: () -> Unit,
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoPerfil())
    val estado: StateFlow<EstadoPerfil> = _estado.asStateFlow()
    private var ocupado = false

    init { carregar() }

    fun carregar() {
        _estado.update { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val p = fonte.perfilPorUsuario(usuario, meuId)
                _estado.update { if (p == null) it.copy(carregando = false, naoEncontrado = true) else it.copy(carregando = false, perfil = p, naoEncontrado = false) }
            } catch (e: ErroApi) {
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA || e.tipo == ErroApi.Tipo.SEM_PERMISSAO) aoSessaoExpirar()
                _estado.update { it.copy(carregando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    fun alternarSeguir() {
        val atual = _estado.value.perfil ?: return
        if (atual.ehEu || ocupado) return
        ocupado = true
        val queria = !atual.euSigo
        ajustar(queria)
        viewModelScope.launch {
            try { if (queria) fonte.seguir(atual.perfil.id) else fonte.deixarDeSeguir(atual.perfil.id) }
            catch (e: ErroApi) {
                ajustar(!queria)
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
                _estado.update { it.copy(aviso = Mensagens.dePost(e)) }
            } finally { ocupado = false }
        }
    }

    private fun ajustar(sigo: Boolean) = _estado.update { e ->
        val p = e.perfil ?: return@update e
        e.copy(perfil = p.copy(euSigo = sigo, seguidores = (p.seguidores + if (sigo) 1 else -1).coerceAtLeast(0)))
    }
}
