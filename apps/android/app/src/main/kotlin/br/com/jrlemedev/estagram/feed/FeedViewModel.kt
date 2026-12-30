package br.com.jrlemedev.estagram.feed

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.cache.CacheLocal
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.LembreteEvento
import br.com.jrlemedev.estagram.rede.AbaEventos
import br.com.jrlemedev.estagram.rede.FonteEventos
import br.com.jrlemedev.estagram.rede.FonteFeed
import br.com.jrlemedev.estagram.rede.ResumoEventoApp
import br.com.jrlemedev.estagram.rede.FontePosts
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.sessao.dePost
import br.com.jrlemedev.estagram.sessao.Validacao
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.Reacao
import br.com.jrlemedev.estagram.sessao.Mensagens
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class EstadoAba(
    val posts: List<PostFeed> = emptyList(),
    val proximo: CursorFeed? = null,
    val carregando: Boolean = false,
    val carregouUmaVez: Boolean = false,
    val erro: String? = null,
    /** true = os posts na tela vêm da cópia local (sem internet); [salvoEmMs] diz de quando ela é. */
    val offline: Boolean = false,
    val salvoEmMs: Long? = null,
)

data class EstadoFeed(
    val aba: AbaFeed = AbaFeed.SEGUINDO,
    val abas: Map<AbaFeed, EstadoAba> = emptyMap(),
    /** Aviso curto de uma ação (curtir, excluir, denunciar...). A tela mostra uma vez e chama [FeedViewModel.limparAviso]. */
    val aviso: String? = null,
    /** Posts da pessoa cujo perfil está aberto (usa as mesmas ações de curtir, editar, excluir e denunciar do feed). */
    val autor: EstadoAba = EstadoAba(),
    val autorId: String? = null,
    /** Post aberto a partir de uma notificação (pode não estar em nenhuma lista carregada). */
    val avulso: PostFeed? = null,
    /** Próximos eventos (ticket 70), iguais nas duas abas. Só em memória; vazio sem internet ou se a consulta falhar. */
    val proximosEventos: List<ResumoEventoApp> = emptyList(),
) {
    val atual get() = abas[aba] ?: EstadoAba()
}

/**
 * Feed com modo offline: mostra primeiro a cópia local (se houver), pede o servidor e troca pela versão nova.
 * Sem rede, a cópia fica na tela com um aviso; quando a internet volta, atualiza sozinho.
 * A cópia só guarda a primeira página, e só o servidor decide o que existe: a primeira página nova
 * substitui a cópia inteira (post apagado ou editado lá some ou muda aqui).
 */
class FeedViewModel(
    private val fonte: FonteFeed,
    private val aoSessaoExpirar: () -> Unit,
    private val usuarioId: String = "",
    private val cache: CacheLocal? = null,
    conectado: Flow<Boolean> = emptyFlow(),
    private val agoraMs: () -> Long = System::currentTimeMillis,
    private val io: CoroutineDispatcher = Dispatchers.IO,
    private val acoes: FontePosts? = null,
    private val eventos: FonteEventos? = null,
    /** O servidor devolveu o feed ou aceitou uma mudança num post (true = a pessoa pediu ou mudou algo): o widget se atualiza. */
    private val aoAtualizar: (Boolean) -> Unit = {},
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoFeed())
    val estado: StateFlow<EstadoFeed> = _estado.asStateFlow()

    init {
        carregarPrimeira(AbaFeed.SEGUINDO)
        // Internet voltou: quem estava vendo a cópia local recebe a versão atual sem precisar pedir.
        viewModelScope.launch {
            var anterior: Boolean? = null
            conectado.collect { agora ->
                val voltou = agora && anterior == false
                anterior = agora
                val aba = _estado.value.aba
                if (!agora) esconderEventos()
                if (voltou && _estado.value.atual.offline && !_estado.value.atual.carregando) carregarPrimeira(aba)
                else if (voltou) carregarEventos()
            }
        }
    }

    fun trocarAba(aba: AbaFeed) {
        _estado.update { it.copy(aba = aba) }
        if (_estado.value.atual.carregouUmaVez.not() && !_estado.value.atual.carregando) carregarPrimeira(aba)
    }

    fun atualizar() = carregarPrimeira(_estado.value.aba, pedido = true)

    // --- Posts de um perfil ---

    private var jobAutor: kotlinx.coroutines.Job? = null

    fun abrirAutor(autorId: String) {
        if (_estado.value.autorId == autorId && _estado.value.autor.carregouUmaVez) return
        jobAutor?.cancel()
        _estado.update { it.copy(autorId = autorId, autor = EstadoAba()) }
        buscarAutor(autorId, null, substituir = true)
    }

    fun recarregarAutor() { _estado.value.autorId?.let { jobAutor?.cancel(); buscarAutor(it, null, substituir = true) } }

    fun maisDoAutor() {
        val id = _estado.value.autorId ?: return
        val a = _estado.value.autor
        val cursor = a.proximo ?: return
        if (a.carregando) return
        buscarAutor(id, cursor, substituir = false)
    }

    /**
     * Abre um post pelo id (notificação ou widget): usa o que já está carregado ou busca no servidor. Com [conferir], pergunta
     * sempre ao servidor (o post pode ter sido apagado depois de aparecer no widget); sem internet, vale o que está carregado.
     */
    fun abrirPostPorId(id: String, conferir: Boolean = false, aoPronto: (String) -> Unit) {
        val carregado = acharPost(id) != null
        if (carregado && !conferir) { aoPronto(id); return }
        viewModelScope.launch {
            try {
                val p = fonte.postPorId(id)
                if (p == null) { avisar("Este post não está mais disponível."); return@launch }
                _estado.update { it.copy(avulso = p) }
                completarReacoes(listOf(p))
                aoPronto(p.id)
            } catch (e: ErroApi) { if (carregado && e.tipo == ErroApi.Tipo.SEM_REDE) aoPronto(id) else falhou(e) }
        }
    }

    fun limparAvulso() = _estado.update { if (it.avulso == null) it else it.copy(avulso = null) }

    fun fecharAutor() { jobAutor?.cancel(); _estado.update { it.copy(autorId = null, autor = EstadoAba()) } }

    private fun buscarAutor(autorId: String, cursor: CursorFeed?, substituir: Boolean) {
        _estado.update { it.copy(autor = it.autor.copy(carregando = true, erro = null)) }
        jobAutor = viewModelScope.launch {
            try {
                val pagina = fonte.feedDoAutor(autorId, cursor)
                completarReacoes(pagina.posts)
                _estado.update { e ->
                    if (e.autorId != autorId) return@update e
                    val base = if (substituir) emptyList() else e.autor.posts
                    val vistos = base.mapTo(HashSet()) { p -> p.id }
                    e.copy(autor = e.autor.copy(posts = base + pagina.posts.filter { p -> p.id !in vistos }, proximo = pagina.proximo, carregando = false, carregouUmaVez = true))
                }
            } catch (e: ErroApi) {
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA || e.tipo == ErroApi.Tipo.SEM_PERMISSAO) aoSessaoExpirar()
                _estado.update { s -> if (s.autorId != autorId) s else s.copy(autor = s.autor.copy(carregando = false, erro = Mensagens.de(e))) }
            }
        }
    }

    fun carregarMais() {
        val aba = _estado.value.aba
        val a = _estado.value.atual
        val cursor = a.proximo ?: return
        if (a.carregando) return
        buscar(aba, cursor, substituir = false)
    }

    private fun carregarPrimeira(aba: AbaFeed, pedido: Boolean = false) {
        carregarEventos()
        buscar(aba, null, substituir = true, pedido)
    }

    private var jobEventos: Job? = null

    /** Faixa do topo: falha em silêncio (o feed nunca depende dela) e nunca vai para a cópia local. */
    private fun carregarEventos() {
        val f = eventos ?: return
        jobEventos?.cancel()
        jobEventos = viewModelScope.launch {
            // Descrição e capa não são usadas na faixa: não ficam guardadas no estado.
            val lista = try { f.listarEventos(AbaEventos.PROXIMOS).map { it.copy(trecho = null, capaPath = null) } } catch (_: ErroApi) { emptyList() }
            _estado.update { it.copy(proximosEventos = lista) }
        }
    }

    /** Sem internet a faixa sai: horário de evento desatualizado é pior que nenhum. */
    private fun esconderEventos() {
        jobEventos?.cancel()
        _estado.update { it.copy(proximosEventos = emptyList()) }
    }

    private fun buscar(aba: AbaFeed, cursor: CursorFeed?, substituir: Boolean, pedido: Boolean = false) {
        mudar(aba) { it.copy(carregando = true, erro = null) }
        viewModelScope.launch {
            // Cópia local primeiro (só quando a tela ainda está vazia): o conteúdo aparece sem esperar a rede.
            if (substituir && _estado.value.abas[aba]?.posts.isNullOrEmpty()) mostrarCopia(aba)
            try {
                val pagina = fonte.feed(aba, cursor)
                if (substituir) { guardarCopia(aba, pagina.posts); aoAtualizar(pedido) }
                completarReacoes(pagina.posts)
                mudar(aba) {
                    // Sem repetir post: a lista pode ter mudado entre uma página e outra.
                    val base = if (substituir) emptyList() else it.posts
                    val vistos = base.mapTo(HashSet()) { p -> p.id }
                    it.copy(
                        posts = base + pagina.posts.filter { p -> p.id !in vistos },
                        proximo = pagina.proximo,
                        carregando = false,
                        carregouUmaVez = true,
                        offline = false,
                        salvoEmMs = null,
                    )
                }
            } catch (e: ErroApi) {
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA || e.tipo == ErroApi.Tipo.SEM_PERMISSAO) aoSessaoExpirar()
                mudar(aba) {
                    // Sem rede e com cópia na tela: mantém a cópia e avisa, em vez de mostrar tela de erro.
                    if (e.tipo == ErroApi.Tipo.SEM_REDE && it.posts.isNotEmpty() && it.salvoEmMs != null) {
                        it.copy(carregando = false, carregouUmaVez = true, offline = true)
                    } else {
                        it.copy(carregando = false, erro = Mensagens.de(e))
                    }
                }
            }
        }
    }

    private suspend fun mostrarCopia(aba: AbaFeed) {
        val c = cache ?: return
        if (usuarioId.isEmpty()) return
        val salvo = withContext(io) { c.lerFeed(usuarioId, aba, agoraMs()) } ?: return
        mudar(aba) {
            // Se a rede respondeu mais rápido que o disco, não sobrescreve com a cópia.
            if (it.posts.isNotEmpty()) it
            else it.copy(posts = salvo.posts, proximo = null, offline = false, salvoEmMs = salvo.salvoEmMs)
        }
    }

    private suspend fun guardarCopia(aba: AbaFeed, posts: List<PostFeed>) {
        val c = cache ?: return
        if (usuarioId.isEmpty()) return
        withContext(io) { c.gravarFeed(usuarioId, aba, posts, agoraMs()) }
    }

    // --- Ações sobre posts ---

    fun limparAviso() = _estado.update { it.copy(aviso = null) }

    private val curtindo = HashSet<String>()

    /** Botão principal: tira a minha reação, ou reage com coração. */
    fun alternarCurtida(postId: String) {
        val post = acharPost(postId) ?: return
        reagir(postId, if (post.resumo.minha != null) null else Reacao.CORACAO, viaCurtir = true)
    }

    /** Duplo toque na imagem: só reage com coração se ainda não reagi (nunca tira nem troca). */
    fun curtirSe(postId: String) {
        val post = acharPost(postId) ?: return
        if (post.resumo.minha == null) reagir(postId, Reacao.CORACAO, viaCurtir = true)
    }

    /**
     * Reage com resposta imediata na tela (reação nula = tirar a minha). O total final vem do servidor e a falha desfaz.
     * Escolher a mesma reação de novo tira.
     */
    fun reagir(postId: String, escolhida: Reacao?, viaCurtir: Boolean = false) {
        val fonte = acoes ?: return
        val post = acharPost(postId) ?: return
        if (!curtindo.add(postId)) return
        val antes = post
        val nova = if (escolhida != null && post.resumo.minha == escolhida.codigo) null else escolhida
        alterarPost(postId) { aplicarReacao(it, nova?.codigo) }
        viewModelScope.launch {
            try {
                // "curtir" simples nunca sobrescreve outra reação; escolher no seletor sempre troca.
                val total = when {
                    nova == null -> fonte.descurtir(postId)
                    viaCurtir && nova == Reacao.CORACAO -> fonte.curtir(postId)
                    else -> fonte.reagir(postId, nova)
                }
                alterarPost(postId) { it.copy(curtidas = total) }
            } catch (e: ErroApi) {
                alterarPost(postId) { atual -> atual.copy(reacoes = antes.reacoes, minhaReacao = antes.minhaReacao, euCurti = antes.euCurti, curtidas = antes.curtidas) }
                falhou(e)
            } finally {
                curtindo.remove(postId)
            }
        }
    }

    private fun aplicarReacao(p: PostFeed, codigo: String?): PostFeed {
        val novo = p.resumo.trocar(codigo)
        val delta = (if (codigo != null) 1 else 0) - (if (p.resumo.minha != null) 1 else 0)
        return p.copy(reacoes = novo.contagens, minhaReacao = codigo, euCurti = codigo != null, curtidas = (p.curtidas + delta).coerceAtLeast(0))
    }

    /** Busca à parte as reações dos posts recém-carregados; se falhar, os posts ficam só com as curtidas (como corações). */
    private fun completarReacoes(posts: List<PostFeed>) {
        val fonte = acoes ?: return
        val ids = posts.map { it.id }.take(50)
        if (ids.isEmpty()) return
        viewModelScope.launch {
            val mapa = try { fonte.reacoesDePosts(ids) } catch (e: ErroApi) { return@launch }
            for ((id, r) in mapa) {
                if (id in curtindo) continue
                alterarPost(id) { it.copy(reacoes = r.contagens, minhaReacao = r.minha) }
            }
        }
        // Enquetes vêm à parte; se falhar, os posts aparecem sem enquete (como antes da função existir).
        viewModelScope.launch {
            val mapa = try { fonte.enquetesDosPosts(ids) } catch (e: ErroApi) { return@launch }
            for ((id, e) in mapa) alterarPost(id) { it.copy(enquete = e) }
        }
    }

    private val votando = HashSet<String>()

    /** Vota (ou troca o voto). O resultado novo vem do servidor; [aoFim] roda ao terminar, com sucesso ou não. */
    fun votarEnquete(postId: String, opcaoId: String, aoFim: () -> Unit = {}) {
        val fonte = acoes ?: run { aoFim(); return }
        if (!votando.add(postId)) { aoFim(); return }
        viewModelScope.launch {
            try {
                val nova = fonte.votarEnquete(postId, opcaoId)
                alterarPost(postId) { it.copy(enquete = nova) }
            } catch (e: ErroApi) { falhou(e) } finally {
                votando.remove(postId)
                aoFim()
            }
        }
    }

    /** Chamado pela tela do post quando comentários foram criados (+1) ou apagados (-1). */
    fun ajustarComentarios(postId: String, delta: Int) =
        alterarPost(postId) { it.copy(comentarios = (it.comentarios + delta).coerceAtLeast(0)) }

    /** [mudarTema] falso mantém o tema; verdadeiro aplica [tema] (null tira). O teto de aplicações por 24 h é do banco. */
    fun editarPost(postId: String, textoBruto: String, tema: String? = null, mudarTema: Boolean = false, aoConcluir: () -> Unit) {
        val fonte = acoes ?: return
        val texto = textoBruto.trim()
        if (mudarTema && tema != null && br.com.jrlemedev.estagram.design.EstagramTemasPost.porId(tema) == null) { avisar("Esse tema não existe."); return }
        if (!Validacao.textoPost(texto)) { avisar("Texto inválido: no máximo 280 caracteres e sem caracteres de controle."); return }
        val post = acharPost(postId) ?: return
        if (texto.isEmpty() && post.imagens.isEmpty()) { avisar("Um post sem imagem precisa de texto."); return }
        viewModelScope.launch {
            try {
                if (mudarTema) fonte.editarPost(postId, texto, tema, true) else fonte.editarPost(postId, texto)
                alterarPost(postId) { it.copy(tema = if (mudarTema) tema else it.tema, texto = texto, editadoEm = if (texto == it.texto) it.editadoEm else java.time.Instant.ofEpochMilli(agoraMs()).toString()) }
                aoAtualizar(true)
                aoConcluir()
            } catch (e: ErroApi) { falhou(e) }
        }
    }

    fun excluirPost(postId: String, aoConcluir: () -> Unit) {
        val fonte = acoes ?: return
        viewModelScope.launch {
            try {
                fonte.removerPost(postId)
                _estado.update { e ->
                    e.copy(
                        abas = e.abas.mapValues { (_, a) -> a.copy(posts = a.posts.filter { it.id != postId }) },
                        autor = e.autor.copy(posts = e.autor.posts.filter { it.id != postId }),
                        avulso = e.avulso?.takeIf { it.id != postId },
                        aviso = "Post excluído.",
                    )
                }
                aoAtualizar(true)
                aoConcluir()
            } catch (e: ErroApi) { falhou(e) }
        }
    }

    fun denunciar(tipo: String, alvoId: String, motivo: MotivoDenuncia, detalhe: String?, aoConcluir: () -> Unit) {
        val fonte = acoes ?: return
        val det = detalhe?.trim()?.takeIf { it.isNotEmpty() }
        if (det != null && (Validacao.pontos(det) > 300 || !Validacao.textoPost(det))) { avisar("Detalhe inválido: no máximo 300 caracteres."); return }
        viewModelScope.launch {
            try {
                fonte.denunciar(tipo, alvoId, motivo, det)
                avisar("Denúncia enviada. A administração vai analisar.")
                aoConcluir()
            } catch (e: ErroApi) { falhou(e) }
        }
    }

    /** Depois de ligar/desligar o lembrete (resposta do banco), o cartão do evento muda em todas as abas e na faixa do topo. */
    fun atualizarLembreteEvento(eventoId: String, vespera: Boolean, noDia: Boolean) {
        val novo = LembreteEvento(vespera, noDia).takeIf { it.ativo }
        val ajustar: (PostFeed) -> PostFeed = { p -> if (p.evento?.id == eventoId) p.copy(evento = p.evento.copy(meuLembrete = novo)) else p }
        _estado.update { e ->
            e.copy(
                abas = e.abas.mapValues { (_, a) -> a.copy(posts = a.posts.map(ajustar)) },
                autor = e.autor.copy(posts = e.autor.posts.map(ajustar)),
                avulso = e.avulso?.let(ajustar),
                proximosEventos = e.proximosEventos.map { if (it.id == eventoId) it.copy(vespera = vespera, noDia = noDia) else it },
            )
        }
    }

    fun avisar(texto: String) = _estado.update { it.copy(aviso = texto) }

    private fun falhou(e: ErroApi) {
        if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
        avisar(Mensagens.dePost(e))
    }

    private fun acharPost(id: String): PostFeed? =
        (_estado.value.abas.values.map { it.posts } + listOf(_estado.value.autor.posts, listOfNotNull(_estado.value.avulso)))
            .firstNotNullOfOrNull { l -> l.firstOrNull { it.id == id } }

    private fun alterarPost(id: String, f: (PostFeed) -> PostFeed) {
        _estado.update { e ->
            e.copy(
                abas = e.abas.mapValues { (_, a) -> a.copy(posts = a.posts.map { if (it.id == id) f(it) else it }) },
                autor = e.autor.copy(posts = e.autor.posts.map { if (it.id == id) f(it) else it }),
                avulso = e.avulso?.let { if (it.id == id) f(it) else it },
            )
        }
    }

    private fun mudar(aba: AbaFeed, f: (EstadoAba) -> EstadoAba) {
        _estado.update { e -> e.copy(abas = e.abas + (aba to f(e.abas[aba] ?: EstadoAba()))) }
    }
}
