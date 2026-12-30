package br.com.jrlemedev.estagram.widget

import br.com.jrlemedev.estagram.cache.CacheLocal
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.Jwt
import br.com.jrlemedev.estagram.rede.SupabaseApi
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.time.Instant

/** Quem agenda o trabalho em segundo plano (WorkManager no app, falso nos testes). */
interface AgendaWidget {
    /** Liga a atualização periódica (repetir não reinicia a contagem). */
    fun ligar()
    fun desligar()
    fun atualizarAgora(manual: Boolean)
    /** Marca a hora em que o conteúdo vence, mesmo sem internet. */
    fun vencerEm(atrasoMs: Long)
}

/**
 * Conteúdo do widget do feed. Usa a mesma [SupabaseApi] do app: a renovação do token é de uso único e a trava que impede duas
 * renovações ao mesmo tempo vive nela. O servidor decide tudo; aqui só se confere se ainda há acesso antes de mostrar.
 */
class ControladorWidget(
    private val api: SupabaseApi,
    private val cache: CacheLocal,
    private val armazem: ArmazemWidget,
    private val agenda: AgendaWidget,
    private val idsNaTela: () -> Set<Int>,
    private val emManutencao: suspend () -> Boolean,
    private val aoMudar: () -> Unit,
    private val agoraMs: () -> Long = System::currentTimeMillis,
    private val io: CoroutineDispatcher = Dispatchers.IO,
) {
    enum class Resultado { FEITO, SEM_WIDGET, SEM_ACESSO, TENTAR_DEPOIS }

    private val trava = Mutex()
    @Volatile private var ultimaAtualizacaoMs = 0L
    @Volatile private var ultimoPedidoMs = 0L

    /** Muda a cada redesenho: um widget já aberto na memória do Glance precisa disto para reler o estado. */
    private val _versao = MutableStateFlow(0)
    val versao: StateFlow<Int> = _versao.asStateFlow()
    private val _atualizando = MutableStateFlow(false)
    val atualizando: StateFlow<Boolean> = _atualizando.asStateFlow()

    val usuarioAtual: String? get() = if (armazem.semAcesso) null else api.sessaoAtual?.usuarioId

    fun redesenhar() { _versao.update { it + 1 }; aoMudar() }

    fun estado(id: Int): EstadoWidget {
        val uid = usuarioAtual
        val config = armazem.ler(id)
        val agora = agoraMs()
        val salvo = if (uid != null && config?.usuarioId == uid) cache.lerWidget(uid, config.aba, agora) else null
        return LogicaWidget.estado(uid, false, config, salvo, Instant.ofEpochMilli(agora))
    }

    // --- Configuração ---

    fun config(id: Int): ConfigWidget? = armazem.ler(id)?.takeIf { it.usuarioId == usuarioAtual }

    /** Widgets desta conta que estão na tela inicial, na ordem em que foram criados. */
    fun daConta(): List<Pair<Int, ConfigWidget>> {
        val ids = idsNaTela()
        return armazem.todos().filter { it.key in ids && it.value.usuarioId == usuarioAtual }.toList().sortedBy { it.first }
    }

    /** Devolve false se não há conta com acesso: nada é gravado. */
    fun configurar(id: Int, aba: AbaFeed, ocultar: Boolean): Boolean {
        val uid = usuarioAtual ?: return false
        armazem.gravar(id, ConfigWidget(uid, aba, ocultar))
        redesenhar()
        agenda.ligar()
        agenda.atualizarAgora(manual = false)
        return true
    }

    /** Há widget na tela (criado, aparelho religado, app atualizado): garante a atualização periódica. */
    fun naTela() = agenda.ligar()

    /** O app validou a conta com o servidor: o widget pode voltar a mostrar conteúdo e a ser configurado. */
    fun entrou() {
        if (!armazem.semAcesso) return
        armazem.semAcesso = false
        redesenhar()
    }

    fun removidos(ids: Collection<Int>) = armazem.remover(ids)

    /** O último widget saiu da tela: nada mais roda e o conteúdo guardado some. */
    fun semWidgets() {
        agenda.desligar()
        cache.limparWidget()
    }

    // --- Pedidos de atualização ---

    /** Botão do widget: no máximo um pedido por minuto. */
    fun pedirManual(): Boolean {
        val agora = agoraMs()
        if (agora - ultimoPedidoMs in 0 until LogicaWidget.INTERVALO_PEDIDO_MS) return false
        ultimoPedidoMs = agora
        agenda.atualizarAgora(manual = true)
        return true
    }

    /** O app carregou o feed. [mudou] = a pessoa editou, publicou ou apagou um post: vale mesmo dentro do intervalo. */
    fun appCarregouFeed(mudou: Boolean = false) {
        if (idsNaTela().isEmpty()) return
        val recente = agoraMs() - ultimaAtualizacaoMs in 0 until LogicaWidget.INTERVALO_PEDIDO_MS
        if (recente && !mudou && !armazem.semAcesso) return
        agenda.ligar()
        agenda.atualizarAgora(manual = false)
    }

    /** A conta está saindo: esconde tudo já, antes de esperar a rede. Chamado de novo quando a saída termina. */
    fun saindo() {
        armazem.semAcesso = true
        cache.limparWidget()
        redesenhar()
    }

    /** Hora de vencer (24 h sem atualizar): apaga o que passou do prazo e redesenha, com ou sem internet. */
    fun vencer() {
        cache.limparWidget(antesDeMs = agoraMs() - LogicaWidget.VALIDADE_MS + 1)
        redesenhar()
    }

    suspend fun atualizar(manual: Boolean = false): Resultado = withContext(io) {
        trava.withLock {
            if (manual) { _atualizando.value = true; redesenhar() }
            try { buscar() } finally { if (manual) { _atualizando.value = false; redesenhar() } }
        }
    }

    private suspend fun buscar(): Resultado {
        val ids = idsNaTela()
        if (ids.isEmpty()) { semWidgets(); return Resultado.SEM_WIDGET }
        val uid = api.sessaoAtual?.usuarioId ?: return negar(null)
        // Manutenção: não consulta o feed e mantém o que está na tela (o prazo de 24 h continua valendo).
        if (emManutencao()) return Resultado.TENTAR_DEPOIS
        try {
            // O banco devolve feed vazio (não um erro) a quem foi suspenso: por isso o perfil é conferido antes.
            val perfil = api.perfil()
            if (!perfil.ativo) return negar(uid)
            if (perfil.admin && api.sessaoAtual?.let { Jwt.nivelAal(it.acesso) } != "aal2") return negar(uid)

            val abas = armazem.todos().filter { it.key in ids && it.value.usuarioId == uid }.values.map { it.aba }.toSet()
            val novos = abas.associateWith { aba ->
                val posts = api.feed(aba, null).posts
                val enquetes = try { api.enquetesDosPosts(posts.map { it.id }).keys } catch (e: ErroApi) {
                    if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) throw e
                    emptySet() // sem as enquetes o post aparece só com o texto
                }
                LogicaWidget.itens(posts, enquetes)
            }
            // A conta pode ter saído ou trocado durante a consulta: nada do que chegou vale mais.
            if (api.sessaoAtual?.usuarioId != uid) return Resultado.SEM_ACESSO
            val agora = agoraMs()
            armazem.semAcesso = false
            novos.forEach { (aba, itens) -> cache.gravarWidget(uid, aba, itens, agora) }
            if (api.sessaoAtual?.usuarioId != uid) { cache.limparWidget(); armazem.semAcesso = true; redesenhar(); return Resultado.SEM_ACESSO }
            ultimaAtualizacaoMs = agora
            if (novos.isNotEmpty()) agenda.vencerEm(LogicaWidget.VALIDADE_MS)
            redesenhar()
            return Resultado.FEITO
        } catch (e: ErroApi) {
            return when (e.tipo) {
                ErroApi.Tipo.SESSAO_EXPIRADA, ErroApi.Tipo.SEM_PERMISSAO -> negar(uid)
                else -> Resultado.TENTAR_DEPOIS
            }
        }
    }

    /**
     * Sessão encerrada, expirada ou recusada: apaga também a cópia offline do app, como em toda saída da conta.
     * Se outra conta já entrou enquanto a resposta vinha, não mexe em nada dela.
     */
    private fun negar(uid: String?): Resultado {
        val atual = api.sessaoAtual?.usuarioId
        if (atual != null && atual != uid) return Resultado.SEM_ACESSO
        armazem.semAcesso = true
        cache.limparTudo()
        redesenhar()
        return Resultado.SEM_ACESSO
    }
}
