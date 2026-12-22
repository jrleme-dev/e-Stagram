package br.com.jrlemedev.estagram.instants

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.imagem.ProcessadorImagem
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteInstants
import br.com.jrlemedev.estagram.rede.DestinatarioInstant
import br.com.jrlemedev.estagram.rede.InstantAberto
import br.com.jrlemedev.estagram.rede.InstantEnviado
import br.com.jrlemedev.estagram.rede.InstantRecebido
import br.com.jrlemedev.estagram.rede.FontePosts
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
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
import java.util.UUID

/** Reações permitidas (lista fixa; o banco confere de novo). */
enum class ReacaoInstant(val codigo: String, val emoji: String, val rotulo: String) {
    CORACAO("coracao", "❤️", "Coração"), RISO("riso", "😂", "Riso"), SURPRESA("surpresa", "😮", "Surpresa"),
    TRISTE("triste", "😢", "Tristeza"), JOIA("joia", "👍", "Joia"), FOGO("fogo", "🔥", "Fogo"),
}

/** Instant aberto na tela. A imagem fica só na memória e some ao fechar. */
class InstantVisto(val id: String, val autorUsuario: String, val autorNome: String, val legenda: String?, val imagem: ByteArray, val reacao: ReacaoInstant? = null) {
    fun copiar(reacao: ReacaoInstant?) = InstantVisto(id, autorUsuario, autorNome, legenda, imagem, reacao)
}

data class EstadoInstants(
    val recebidos: List<InstantRecebido> = emptyList(),
    val enviados: List<InstantEnviado> = emptyList(),
    val carregando: Boolean = false,
    val carregouUmaVez: Boolean = false,
    val erro: String? = null,
    val aviso: String? = null,
    val abrindo: Boolean = false,
    val visto: InstantVisto? = null,
    val enviando: Boolean = false,
    /** Instant recém-enviado que ainda pode ser desfeito (10 s). */
    val desfazivel: String? = null,
    /** Quantas pessoas receberam o último envio (a tela de sucesso só aparece depois da confirmação do servidor). */
    val enviadoPara: Int? = null,
    val desfeito: Boolean = false,
    /** Destinatários dos Instants enviados, carregados quando a pessoa expande o cartão. */
    val destinatarios: Map<String, List<DestinatarioInstant>> = emptyMap(),
) {
    val pendentes get() = recebidos.size
}

class InstantsViewModel(
    private val fonte: FonteInstants,
    private val acoes: FontePosts,
    private val processador: ProcessadorImagem,
    private val aoSessaoExpirar: () -> Unit,
    private val espera: suspend (Long) -> Unit = { delay(it) },
    private val novoId: () -> String = { UUID.randomUUID().toString() },
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoInstants())
    val estado: StateFlow<EstadoInstants> = _estado.asStateFlow()
    private var janelaDesfazer: Job? = null
    /** Mesma foto, mesma chave de envio: repetir depois de uma falha não gera um segundo Instant. */
    private var envioPendente: Pair<String, String>? = null

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    /** Só a caixa de entrada (para o selo); falha em silêncio. */
    fun atualizarRecebidos() {
        viewModelScope.launch {
            try { val r = fonte.instantsRecebidos(); _estado.update { it.copy(recebidos = r) } }
            catch (e: ErroApi) { if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar() }
        }
    }

    fun atualizar() {
        _estado.update { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val r = fonte.instantsRecebidos(); val e = fonte.instantsEnviados()
                _estado.update { it.copy(recebidos = r, enviados = e, carregando = false, carregouUmaVez = true) }
            } catch (e: ErroApi) {
                falha(e, comoErro = true)
            }
        }
    }

    /** Abre uma vez. O banco marca como visto de forma atômica; depois disso não há como abrir de novo. */
    fun abrir(id: String) {
        if (_estado.value.abrindo || _estado.value.visto != null) return
        _estado.update { it.copy(abrindo = true) }
        viewModelScope.launch {
            try {
                val a: InstantAberto = fonte.abrirInstant(id)
                val bytes = fonte.baixarInstant(a.arquivoPath)
                _estado.update { s ->
                    s.copy(abrindo = false, visto = InstantVisto(id, a.autorUsuario, a.autorNome, a.legenda, bytes), recebidos = s.recebidos.filterNot { it.id == id })
                }
            } catch (e: ErroApi) {
                _estado.update { s -> s.copy(abrindo = false, recebidos = if (e.codigo == "instant_indisponivel") s.recebidos.filterNot { it.id == id } else s.recebidos) }
                falha(e)
            }
        }
    }

    fun fechar() = _estado.update { it.copy(visto = null) }

    /** Sai da tela de sucesso do envio. */
    fun concluirEnvio() = _estado.update { it.copy(enviadoPara = null, desfeito = false, desfazivel = null) }

    /** Carrega quem recebeu um Instant meu (uma vez por cartão expandido). */
    fun carregarDestinatarios(id: String) {
        if (_estado.value.destinatarios.containsKey(id)) return
        viewModelScope.launch {
            try { val d = fonte.instantDestinatarios(id); _estado.update { it.copy(destinatarios = it.destinatarios + (id to d)) } }
            catch (e: ErroApi) { falha(e) }
        }
    }

    /** Silencia quem enviou direto da central (sem abrir o Instant). O banco esconde os pendentes dessa pessoa. */
    fun silenciar(usuario: String) {
        viewModelScope.launch {
            try {
                fonte.silenciarInstants(usuario)
                _estado.update { s -> s.copy(recebidos = s.recebidos.filterNot { it.autorUsuario == usuario }, aviso = "Você não verá mais Instants de @$usuario.") }
                atualizarRecebidos()
            } catch (e: ErroApi) { falha(e) }
        }
    }

    fun reagir(r: ReacaoInstant) {
        val v = _estado.value.visto ?: return
        if (v.reacao != null) return
        viewModelScope.launch {
            try {
                fonte.reagirInstant(v.id, r.codigo)
                _estado.update { s -> s.copy(visto = s.visto?.takeIf { it.id == v.id }?.copiar(r) ?: s.visto, aviso = "Reação enviada.") }
            } catch (e: ErroApi) { falha(e) }
        }
    }

    fun denunciar(motivo: MotivoDenuncia, detalhe: String?, aoConcluir: () -> Unit) {
        val v = _estado.value.visto ?: return
        val det = detalhe?.trim()?.takeIf { it.isNotEmpty() }
        if (det != null && (Validacao.pontos(det) > 300 || !Validacao.textoPost(det))) { _estado.update { it.copy(aviso = "Detalhe inválido: no máximo 300 caracteres.") }; return }
        viewModelScope.launch {
            try {
                acoes.denunciar("instant", v.id, motivo, det)
                _estado.update { it.copy(aviso = "Denúncia enviada. A administração vai analisar.") }
                aoConcluir()
            } catch (e: ErroApi) { falha(e) }
        }
    }

    fun silenciarRemetente(aoConcluir: () -> Unit) {
        val v = _estado.value.visto ?: return
        viewModelScope.launch {
            try {
                fonte.silenciarInstants(v.autorUsuario)
                _estado.update { it.copy(aviso = "Você não verá mais Instants de @${v.autorUsuario}.") }
                aoConcluir()
            } catch (e: ErroApi) { falha(e) }
        }
    }

    /** [origem] é a foto recém-tirada (content://). Prepara, sobe e avisa; a decisão de mútuos e limites é do banco. */
    fun enviar(origem: String, legendaBruta: String, aoConcluir: () -> Unit) {
        if (_estado.value.enviando) return
        val legenda = legendaBruta.trim()
        if (Validacao.pontos(legenda) > 100 || !Validacao.textoPost(legenda)) { _estado.update { it.copy(aviso = "A legenda passa de 100 caracteres ou tem caracteres não permitidos.") }; return }
        _estado.update { it.copy(enviando = true) }
        viewModelScope.launch {
            try {
                val pronta = processador.preparar(origem)
                if (pronta == null) { _estado.update { it.copy(enviando = false, aviso = "Não foi possível usar a foto. Tire outra.") }; return@launch }
                val id = envioPendente?.takeIf { it.first == origem }?.second ?: novoId().also { envioPendente = origem to it }
                val n = fonte.enviarInstant(id, pronta.bytes, legenda.ifEmpty { null })
                envioPendente = null
                _estado.update { it.copy(enviando = false, desfazivel = id, enviadoPara = n, desfeito = false, aviso = "Instant enviado para $n ${if (n == 1) "pessoa" else "pessoas"}.") }
                janelaDesfazer?.cancel()
                janelaDesfazer = launch { espera(JANELA_DESFAZER_MS); _estado.update { s -> if (s.desfazivel == id) s.copy(desfazivel = null) else s } }
                atualizar()
                aoConcluir()
            } catch (e: ErroApi) {
                _estado.update { it.copy(enviando = false) }
                falha(e)
            }
        }
    }

    fun desfazer() {
        val id = _estado.value.desfazivel ?: return
        _estado.update { it.copy(desfazivel = null) }
        viewModelScope.launch {
            try { fonte.desfazerInstant(id); _estado.update { it.copy(desfeito = true, aviso = "Instant desfeito.") }; atualizar() }
            catch (e: ErroApi) { falha(e) }
        }
    }

    private fun falha(e: ErroApi, comoErro: Boolean = false) {
        if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA || e.tipo == ErroApi.Tipo.SEM_PERMISSAO) aoSessaoExpirar()
        val msg = Mensagens.dePost(e)
        _estado.update { if (comoErro) it.copy(carregando = false, erro = msg) else it.copy(aviso = msg) }
    }

    companion object { const val JANELA_DESFAZER_MS = 10_000L }
}
