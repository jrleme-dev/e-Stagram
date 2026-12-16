package br.com.jrlemedev.estagram.publicar

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.imagem.ProcessadorImagem
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FontePublicar
import br.com.jrlemedev.estagram.rede.ImagemParaPublicar
import br.com.jrlemedev.estagram.rede.ImagemPreparada
import br.com.jrlemedev.estagram.rede.SugestaoMencao
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.Validacao
import br.com.jrlemedev.estagram.sessao.dePost
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

class ImagemEscolhida(val chave: Long, val imagem: ImagemPreparada, val alt: String = "")

data class EstadoPublicar(
    val texto: String = "",
    val imagens: List<ImagemEscolhida> = emptyList(),
    val preparando: Int = 0,
    val enviando: Boolean = false,
    val erro: String? = null,
    val sugestoes: List<SugestaoMencao> = emptyList(),
)

class PublicarViewModel(
    private val fonte: FontePublicar,
    private val processador: ProcessadorImagem,
    private val aoSessaoExpirar: () -> Unit,
    private val espera: suspend (Long) -> Unit = { delay(it) },
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoPublicar())
    val estado: StateFlow<EstadoPublicar> = _estado.asStateFlow()
    private var proximaChave = 1L
    private var buscaMencao: Job? = null

    fun mudarTexto(novo: String) {
        val t = novo.take(MAXIMO_DIGITADO)
        _estado.update { it.copy(texto = t, erro = null) }
        val consulta = TRECHO_MENCAO.find(t)?.groupValues?.get(1)?.lowercase()
        buscaMencao?.cancel()
        if (consulta == null || consulta.isEmpty()) { _estado.update { it.copy(sugestoes = emptyList()) }; return }
        buscaMencao = viewModelScope.launch {
            espera(250)
            try {
                val lista = fonte.sugerirMencoes(consulta)
                _estado.update { it.copy(sugestoes = lista) }
            } catch (e: ErroApi) {
                _estado.update { it.copy(sugestoes = emptyList()) }
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
            }
        }
    }

    fun escolherSugestao(usuario: String) {
        val atual = _estado.value.texto
        val m = TRECHO_MENCAO.find(atual) ?: return
        val novo = atual.substring(0, m.range.first) + "@$usuario "
        _estado.update { it.copy(texto = novo.take(MAXIMO_DIGITADO), sugestoes = emptyList()) }
    }

    /** Recebe as imagens escolhidas (uris `content://`). Só cabem 4 no total. */
    fun adicionar(origens: List<String>, aoTerminar: (String) -> Unit = {}) {
        val vagas = MAX_IMAGENS - _estado.value.imagens.size - _estado.value.preparando
        if (vagas <= 0) { _estado.update { it.copy(erro = "No máximo 4 imagens por publicação.") }; origens.forEach(aoTerminar); return }
        origens.drop(vagas).forEach(aoTerminar)
        origens.take(vagas).forEach { origem ->
            _estado.update { it.copy(preparando = it.preparando + 1, erro = null) }
            viewModelScope.launch {
                val pronta = try { processador.preparar(origem) } finally { aoTerminar(origem) }
                _estado.update { s ->
                    val s2 = s.copy(preparando = s.preparando - 1)
                    if (pronta == null) s2.copy(erro = "Uma imagem não é válida. Use JPEG, PNG ou WebP.")
                    else s2.copy(imagens = s2.imagens + ImagemEscolhida(proximaChave++, pronta))
                }
            }
        }
    }

    fun remover(chave: Long) = _estado.update { s -> s.copy(imagens = s.imagens.filterNot { it.chave == chave }, erro = null) }

    fun mudarAlt(chave: Long, alt: String) =
        _estado.update { s -> s.copy(imagens = s.imagens.map { if (it.chave == chave) ImagemEscolhida(it.chave, it.imagem, alt.take(250)) else it }) }

    fun publicar(aoConcluir: () -> Unit) {
        val s = _estado.value
        if (s.enviando || s.preparando > 0) return
        val texto = s.texto.trim()
        val erro = when {
            texto.isEmpty() && s.imagens.isEmpty() -> "Escreva algo ou adicione uma imagem."
            !Validacao.textoPost(texto) -> "O texto passa de 280 caracteres ou tem caracteres não permitidos."
            s.imagens.any { !Validacao.textoAlternativo(it.alt.trim()) } -> "O texto alternativo passa de 200 caracteres."
            else -> null
        }
        if (erro != null) { _estado.update { it.copy(erro = erro) }; return }
        _estado.update { it.copy(enviando = true, erro = null) }
        viewModelScope.launch {
            try {
                fonte.publicar(texto, s.imagens.map { ImagemParaPublicar(it.imagem, it.alt.trim().ifEmpty { null }) })
                _estado.value = EstadoPublicar()
                aoConcluir()
            } catch (e: ErroApi) {
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
                _estado.update { it.copy(enviando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    companion object {
        const val MAX_IMAGENS = 4
        private const val MAXIMO_DIGITADO = 400
        // Um "@" no começo ou depois de espaço, seguido do que já foi digitado do nome, no fim do texto.
        private val TRECHO_MENCAO = Regex("(?:^|(?<=\\s))@([a-z0-9_.]{0,30})$", RegexOption.IGNORE_CASE)
    }
}
