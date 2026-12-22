package br.com.jrlemedev.estagram.mensagens

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.rede.BloqueadoApp
import br.com.jrlemedev.estagram.rede.ContatoApp
import br.com.jrlemedev.estagram.rede.ConversaApp
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.EstadoConversaApp
import br.com.jrlemedev.estagram.rede.FonteMensagens
import br.com.jrlemedev.estagram.rede.MensagemApp
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.dePost
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.OffsetDateTime
import java.util.UUID

/** Regras puras das mensagens diretas. O banco confere tudo de novo; aqui só se evita mandar lixo. */
object LogicaMensagens {
    const val LIMITE_TEXTO = 1000
    const val TAMANHO_PAGINA = 50
    const val JANELA_EDICAO_S = 30 * 60L
    const val INTERVALO_LISTA_MS = 30_000L
    private val CONTROLE = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F]")

    /** Texto aparado, de 1 a 1.000 caracteres (por pontos de código) e sem caracteres de controle; nulo se inválido. */
    fun texto(bruto: String): String? {
        val t = bruto.replace("\r", "").trim()
        val n = t.codePointCount(0, t.length)
        return if (n in 1..LIMITE_TEXTO && !CONTROLE.containsMatchIn(t)) t else null
    }

    /** Junta por id (substitui as alteradas), em ordem crescente; pendentes (id negativo) ficam no fim. */
    fun mesclar(atual: List<MensagemApp>, novas: List<MensagemApp>): List<MensagemApp> {
        if (novas.isEmpty()) return atual
        val mapa = LinkedHashMap<Long, MensagemApp>()
        atual.forEach { mapa[it.id] = it }
        novas.forEach { mapa[it.id] = it }
        return mapa.values.sortedWith(compareBy<MensagemApp> { it.pendente }.thenBy { it.id })
    }

    /** Maior id e maior atualizada_em já vistos (ignora pendentes), para a consulta incremental. */
    fun marcas(msgs: List<MensagemApp>): Pair<Long?, String?> {
        val reais = msgs.filter { !it.pendente }
        return reais.maxOfOrNull { it.id } to reais.maxOfOrNull { it.atualizadaEm }
    }

    /** Intervalo entre consultas: 3 s com novidade recente, até 10 s com a conversa parada. */
    fun intervaloMs(msSemNovidade: Long): Long = when {
        msSemNovidade < 60_000 -> 3_000
        msSemNovidade < 5 * 60_000 -> 5_000
        else -> 10_000
    }

    fun podeEditar(m: MensagemApp, agoraS: Long): Boolean {
        if (!m.minha || m.removidaEm != null || m.pendente) return false
        val criada = try { OffsetDateTime.parse(m.criadaEm).toEpochSecond() } catch (_: Exception) { return false }
        return agoraS - criada < JANELA_EDICAO_S
    }

    /** Mensagens fixas; nunca texto vindo do servidor. */
    fun erro(e: ErroApi): String = when (e.codigo) {
        "limite_mensagens" -> "Muitas mensagens em pouco tempo. Aguarde um pouco e tente de novo."
        "limite_conversas" -> "Limite de conversas atingido. Tente mais tarde."
        "conversa_indisponivel" -> "Esta conversa não está disponível agora."
        "mensagem_invalida", "texto_invalido" -> "Confira o texto (de 1 a 1.000 caracteres)."
        "mensagem_nao_editavel" -> "Só dá para editar até 30 minutos depois de enviar."
        "acao_invalida" -> "Não foi possível fazer isso com esta conta."
        else -> Mensagens.dePost(e)
    }
}

data class EstadoConversas(
    val conversas: List<ConversaApp> = emptyList(),
    val carregando: Boolean = false,
    val carregouUmaVez: Boolean = false,
    val erro: String? = null,
    /** Mensagens não lidas (conversas silenciadas não contam). */
    val naoLidas: Int = 0,
    val aviso: String? = null,
    val confirmarLeitura: Boolean = true,
    val bloqueados: List<BloqueadoApp> = emptyList(),
    /** Nova conversa: null = ainda não carregou. */
    val contatos: List<ContatoApp>? = null,
    val contatosErro: String? = null,
)

/** Caixa de entrada, selo do menu, abrir conversa, preferências e bloqueados. */
class ConversasViewModel(
    private val fonte: FonteMensagens,
    private val aoSessaoExpirar: () -> Unit,
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoConversas())
    val estado: StateFlow<EstadoConversas> = _estado.asStateFlow()

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    private fun falhou(e: ErroApi): String {
        if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
        return LogicaMensagens.erro(e)
    }

    /** Só o número do selo (barato; falha em silêncio). */
    fun atualizarContador() {
        viewModelScope.launch {
            try { val n = fonte.mensagensNaoLidas(); _estado.update { it.copy(naoLidas = n) } }
            catch (e: ErroApi) { if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar() }
        }
    }

    /** Conversas apagadas/bloqueadas cujo pedido ao servidor ainda não terminou: ficam fora da lista para ela não "voltar" numa atualização. */
    private val removidas = mutableSetOf<String>()

    /** Tira a conversa da lista na hora (otimista). */
    fun removerLocal(id: String) {
        removidas.add(id)
        _estado.update { e -> e.copy(conversas = e.conversas.filter { it.id != id }) }
    }

    /** Fim do pedido ao servidor: sucesso mantém fora; falha traz a conversa de volta com uma nova leitura. */
    fun fimRemocao(id: String, ok: Boolean) {
        removidas.remove(id)
        atualizar(silencioso = true)
        if (!ok) _estado.update { it.copy(aviso = "Não foi possível concluir. A conversa voltou para a lista.") }
    }

    fun atualizar(silencioso: Boolean = false) {
        if (!silencioso) _estado.update { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val lista = fonte.conversas().filter { it.id !in removidas }
                _estado.update { it.copy(conversas = lista, carregando = false, carregouUmaVez = true, erro = null, naoLidas = lista.filter { c -> !c.silenciada }.sumOf { c -> c.naoLidas }) }
            } catch (e: ErroApi) {
                val m = falhou(e)
                _estado.update { it.copy(carregando = false, erro = if (silencioso && it.carregouUmaVez) null else m) }
            }
        }
    }

    /** Abre (ou retoma) a conversa com a pessoa; o resultado é o id da conversa. */
    fun abrirCom(perfilId: String, aoPronto: (String) -> Unit) {
        viewModelScope.launch {
            try { aoPronto(fonte.iniciarConversa(perfilId)) }
            catch (e: ErroApi) { val m = falhou(e); _estado.update { it.copy(aviso = m) } }
        }
    }

    /** Nova conversa: busca no servidor (a regra de quem pode é do banco). Só vale a última busca pedida. */
    private var buscaContatos = 0
    fun buscarContatos(busca: String) {
        val minha = ++buscaContatos
        viewModelScope.launch {
            try {
                val itens = fonte.contatosMutuos(busca)
                if (minha == buscaContatos) _estado.update { it.copy(contatos = itens, contatosErro = null) }
            } catch (e: ErroApi) {
                val m = falhou(e)
                if (minha == buscaContatos) _estado.update { it.copy(contatos = emptyList(), contatosErro = m) }
            }
        }
    }

    fun limparContatos() { buscaContatos++; _estado.update { it.copy(contatos = null, contatosErro = null) } }

    fun carregarConfiguracao() {
        viewModelScope.launch {
            try {
                val c = fonte.confirmarLeitura()
                val b = fonte.bloqueados()
                _estado.update { it.copy(confirmarLeitura = c, bloqueados = b) }
            } catch (e: ErroApi) { val m = falhou(e); _estado.update { it.copy(aviso = m) } }
        }
    }

    fun definirConfirmarLeitura(ativo: Boolean) {
        val antes = _estado.value.confirmarLeitura
        _estado.update { it.copy(confirmarLeitura = ativo) }
        viewModelScope.launch {
            try { fonte.definirConfirmarLeitura(ativo) }
            catch (e: ErroApi) { val m = falhou(e); _estado.update { it.copy(confirmarLeitura = antes, aviso = m) } }
        }
    }

    fun desbloquear(b: BloqueadoApp) {
        viewModelScope.launch {
            try { fonte.desbloquear(b.id); _estado.update { it.copy(bloqueados = it.bloqueados.filter { x -> x.id != b.id }) } }
            catch (e: ErroApi) { val m = falhou(e); _estado.update { it.copy(aviso = m) } }
        }
    }

    /** Bloqueia a pessoa (a partir do perfil). */
    fun bloquear(perfilId: String, aoPronto: () -> Unit) {
        viewModelScope.launch {
            try { fonte.bloquear(perfilId); aoPronto() }
            catch (e: ErroApi) { val m = falhou(e); _estado.update { it.copy(aviso = m) } }
        }
    }
}

data class EstadoConversa(
    val estado: EstadoConversaApp? = null,
    val mensagens: List<MensagemApp> = emptyList(),
    val temMais: Boolean = false,
    val carregando: Boolean = false,
    val carregouUmaVez: Boolean = false,
    val erro: String? = null,
    val aviso: String? = null,
    val enviando: Boolean = false,
    val podeEnviar: Boolean = false,
    val indisponivel: Boolean = false,
    val silenciada: Boolean = false,
    val lidoAte: Long? = null,
)

/** Uma conversa aberta: leitura, envio (idempotente), edição, apagar, sondagem incremental e "visto". */
class ConversaViewModel(
    private val fonte: FonteMensagens,
    val conversaId: String,
    private val aoSessaoExpirar: () -> Unit,
    private val novoId: () -> String = { UUID.randomUUID().toString() },
    private val agoraMs: () -> Long = { System.currentTimeMillis() },
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoConversa())
    val estado: StateFlow<EstadoConversa> = _estado.asStateFlow()
    private var ultimoLido = 0L
    private var ultimaNovidade = agoraMs()
    private var tempId = 0L

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    private fun falhou(e: ErroApi): String {
        if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
        return LogicaMensagens.erro(e)
    }

    fun msSemNovidade(): Long = agoraMs() - ultimaNovidade

    fun carregar() {
        _estado.update { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            try {
                val est = fonte.estadoConversa(conversaId)
                val lista = fonte.mensagens(conversaId, null, null, null, LogicaMensagens.TAMANHO_PAGINA).sortedBy { it.id }
                ultimaNovidade = agoraMs()
                _estado.update {
                    it.copy(
                        estado = est, mensagens = lista, temMais = lista.size == LogicaMensagens.TAMANHO_PAGINA, carregando = false, carregouUmaVez = true,
                        podeEnviar = est.podeEnviar, indisponivel = est.indisponivel, silenciada = est.silenciada, lidoAte = est.outroLidoAte,
                    )
                }
                marcarLida()
            } catch (e: ErroApi) {
                val m = falhou(e)
                _estado.update { it.copy(carregando = false, erro = m) }
            }
        }
    }

    /** Consulta só o que é novo ou mudou; falhas de rede passam em silêncio (a próxima tentativa corrige). */
    fun sondar() {
        viewModelScope.launch { sondarAgora() }
    }

    suspend fun sondarAgora() {
        val atual = _estado.value
        if (!atual.carregouUmaVez) return
        val (depois, desde) = LogicaMensagens.marcas(atual.mensagens)
        try {
            val novas = fonte.mensagens(conversaId, null, depois ?: 0, desde, 100)
            val est = fonte.estadoConversa(conversaId)
            if (novas.isNotEmpty()) ultimaNovidade = agoraMs()
            _estado.update {
                it.copy(
                    mensagens = LogicaMensagens.mesclar(it.mensagens, novas), podeEnviar = est.podeEnviar, indisponivel = est.indisponivel,
                    lidoAte = est.outroLidoAte, silenciada = est.silenciada,
                )
            }
            if (novas.any { !it.minha }) marcarLida()
        } catch (e: ErroApi) {
            if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA || e.tipo == ErroApi.Tipo.SEM_PERMISSAO) aoSessaoExpirar()
        }
    }

    fun carregarAnteriores() {
        val primeira = _estado.value.mensagens.firstOrNull { !it.pendente } ?: return
        viewModelScope.launch {
            try {
                val mais = fonte.mensagens(conversaId, primeira.id, null, null, LogicaMensagens.TAMANHO_PAGINA)
                _estado.update { it.copy(mensagens = LogicaMensagens.mesclar(it.mensagens, mais), temMais = mais.size == LogicaMensagens.TAMANHO_PAGINA) }
            } catch (e: ErroApi) { val m = falhou(e); _estado.update { it.copy(aviso = m) } }
        }
    }

    private fun marcarLida() {
        val ultima = _estado.value.mensagens.lastOrNull { !it.minha && !it.pendente }?.id ?: return
        if (ultima <= ultimoLido) return
        ultimoLido = ultima
        viewModelScope.launch {
            try { fonte.marcarLida(conversaId, ultima) } catch (_: ErroApi) { ultimoLido = 0 }
        }
    }

    /** Envia (ou, com [editando], salva a edição). [aoResultado] diz se deu certo, para a tela limpar o campo. */
    fun enviar(bruto: String, respondendo: MensagemApp?, editando: MensagemApp?, aoResultado: (Boolean) -> Unit) {
        val texto = LogicaMensagens.texto(bruto)
        if (texto == null || _estado.value.enviando) { aoResultado(false); return }
        _estado.update { it.copy(enviando = true) }
        if (editando != null) {
            viewModelScope.launch {
                try { fonte.editarMensagem(editando.id, texto); sondarAgora(); aoResultado(true) }
                catch (e: ErroApi) { val m = falhou(e); _estado.update { it.copy(aviso = m) }; aoResultado(false) }
                finally { _estado.update { it.copy(enviando = false) } }
            }
            return
        }
        // O id vem do aparelho: repetir o envio (rede ruim, toque duplo) nunca duplica a mensagem no banco.
        val idCliente = novoId()
        val provisoria = MensagemApp(
            id = --tempId, minha = true, texto = texto, respostaA = respondendo?.id, respostaTexto = respondendo?.texto,
            criadaEm = OffsetDateTime.now().toString(), pendente = true,
        )
        _estado.update { it.copy(mensagens = LogicaMensagens.mesclar(it.mensagens, listOf(provisoria))) }
        viewModelScope.launch {
            try {
                fonte.enviarMensagem(conversaId, idCliente, texto, respondendo?.id)
                _estado.update { it.copy(mensagens = it.mensagens.filter { m -> m.id != provisoria.id }) }
                ultimaNovidade = agoraMs()
                sondarAgora()
                aoResultado(true)
            } catch (e: ErroApi) {
                val m = falhou(e)
                _estado.update { it.copy(mensagens = it.mensagens.filter { x -> x.id != provisoria.id }, aviso = m) }
                aoResultado(false)
            } finally { _estado.update { it.copy(enviando = false) } }
        }
    }

    fun apagar(m: MensagemApp) {
        viewModelScope.launch {
            try { fonte.apagarMensagem(m.id); sondarAgora() }
            catch (e: ErroApi) { val x = falhou(e); _estado.update { it.copy(aviso = x) } }
        }
    }

    fun alternarSilencio() {
        val novo = !_estado.value.silenciada
        viewModelScope.launch {
            try { fonte.silenciarConversa(conversaId, novo); _estado.update { it.copy(silenciada = novo) } }
            catch (e: ErroApi) { val m = falhou(e); _estado.update { it.copy(aviso = m) } }
        }
    }

    /** [aoInicio] roda já ao confirmar (a lista tira a conversa na hora); [aoFim] diz se o servidor aceitou. */
    fun apagarConversa(aoInicio: () -> Unit, aoFim: (Boolean) -> Unit) {
        aoInicio()
        viewModelScope.launch {
            try { fonte.ocultarConversa(conversaId); aoFim(true) }
            catch (e: ErroApi) { falhou(e); aoFim(false) }
        }
    }

    fun bloquearOutro(aoInicio: () -> Unit, aoFim: (Boolean) -> Unit) {
        val id = _estado.value.estado?.outroId ?: return
        aoInicio()
        viewModelScope.launch {
            try { fonte.bloquear(id); aoFim(true) }
            catch (e: ErroApi) { falhou(e); aoFim(false) }
        }
    }

    fun denunciar(m: MensagemApp, motivo: MotivoDenuncia, detalhe: String?) {
        viewModelScope.launch {
            try { fonte.denunciarMensagem(m.id, motivo, detalhe?.trim()?.takeIf { it.isNotEmpty() }); _estado.update { it.copy(aviso = "Denúncia enviada. Obrigado.") } }
            catch (e: ErroApi) { val x = falhou(e); _estado.update { it.copy(aviso = x) } }
        }
    }
}
