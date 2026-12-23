package br.com.jrlemedev.estagram.post

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import br.com.jrlemedev.estagram.rede.ComentarioApp
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.imagem.ProcessadorImagem
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FigurinhaApp
import br.com.jrlemedev.estagram.rede.FontePosts
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.rede.PerfilApp
import br.com.jrlemedev.estagram.rede.Reacao
import br.com.jrlemedev.estagram.rede.ResumoReacoes
import br.com.jrlemedev.estagram.sessao.Validacao
import br.com.jrlemedev.estagram.sessao.dePost
import br.com.jrlemedev.estagram.sessao.Mensagens
import kotlinx.coroutines.delay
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
    /** Respostas já carregadas, por comentário de origem. */
    val respostas: Map<String, List<ComentarioApp>> = emptyMap(),
    val respostasProximo: Map<String, CursorFeed> = emptyMap(),
    val abertos: Set<String> = emptySet(),
    val carregandoRespostas: Set<String> = emptySet(),
    val erro: String? = null,
    val aviso: String? = null,
    /** Sugestões de @ para o texto que está sendo digitado no comentário. */
    val sugestoes: List<br.com.jrlemedev.estagram.rede.SugestaoMencao> = emptyList(),
)

/** Seletor de figurinhas (biblioteca comum): lista paginada, aba "Minhas" e criação a partir de uma imagem. */
data class EstadoFigurinhas(
    val itens: List<FigurinhaApp> = emptyList(),
    val proximo: CursorFeed? = null,
    val minhas: Boolean = false,
    val carregando: Boolean = false,
    val criando: Boolean = false,
    val erro: String? = null,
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
    private val processador: ProcessadorImagem? = null,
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
                completarReacoes(p.comentarios.map { it.id })
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(carregando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    /** Envia um comentário. [aoEnviar] roda só se o servidor aceitou (a tela limpa o campo). */
    private var buscaMencao: kotlinx.coroutines.Job? = null

    /** Chamado a cada mudança do texto do comentário: se termina em "@trecho", pede sugestões (250 ms depois da última tecla). */
    fun sugerirMencao(texto: String) {
        val consulta = TRECHO_MENCAO.find(texto)?.groupValues?.get(1)?.lowercase()
        buscaMencao?.cancel()
        if (consulta.isNullOrEmpty()) { if (_estado.value.sugestoes.isNotEmpty()) _estado.update { it.copy(sugestoes = emptyList()) }; return }
        buscaMencao = viewModelScope.launch {
            delay(250)
            try {
                val lista = fonte.sugerirMencoes(consulta)
                _estado.update { it.copy(sugestoes = lista) }
            } catch (e: ErroApi) {
                _estado.update { it.copy(sugestoes = emptyList()) }
                if (e.tipo == ErroApi.Tipo.SESSAO_EXPIRADA) aoSessaoExpirar()
            }
        }
    }

    fun limparSugestoes() { buscaMencao?.cancel(); _estado.update { it.copy(sugestoes = emptyList()) } }

    /** Troca o "@trecho" do fim do texto pelo usuário escolhido. */
    fun aplicarSugestao(texto: String, usuario: String): String {
        val m = TRECHO_MENCAO.find(texto) ?: return texto
        limparSugestoes()
        return texto.substring(0, m.range.first) + "@$usuario "
    }

    fun comentar(bruto: String, aoEnviar: () -> Unit) = comentar(bruto, null, aoEnviar)

    /** Com [respondendo], a resposta entra na lista de respostas do comentário de origem. */
    fun comentar(bruto: String, respondendo: ComentarioApp?, aoEnviar: () -> Unit) = comentar(bruto, respondendo, null, aoEnviar)

    /** Com [figurinha], o texto pode ficar vazio (o banco confere tudo de novo). */
    fun comentar(bruto: String, respondendo: ComentarioApp?, figurinha: FigurinhaApp?, aoEnviar: () -> Unit) {
        val texto = bruto.trim()
        if (_estado.value.enviando) return
        if (!(texto.isEmpty() && figurinha != null) && !Validacao.textoComentario(texto)) {
            _estado.update { it.copy(aviso = "Escreva de 1 a 500 caracteres, sem caracteres de controle.") }
            return
        }
        val id = UUID.randomUUID().toString()
        _estado.update { it.copy(enviando = true, aviso = null) }
        viewModelScope.launch {
            try {
                val novo = ComentarioApp(
                    id, texto, agoraIso(), eu.id, eu.usuario, eu.nome, ehMeu = true,
                    figurinhaId = figurinha?.id, figurinhaPath = figurinha?.path, figurinhaAnimada = figurinha?.animada,
                    figurinhaSomPath = figurinha?.somPath,
                )
                if (respondendo == null) {
                    if (figurinha == null) fonte.comentar(id, postId, texto) else fonte.comentarComFigurinha(id, postId, texto, null, figurinha.id)
                    _estado.update { it.copy(comentarios = it.comentarios + novo, enviando = false) }
                } else {
                    if (figurinha == null) fonte.responder(id, postId, texto, respondendo.id) else fonte.comentarComFigurinha(id, postId, texto, respondendo.id, figurinha.id)
                    val raiz = raizDe(respondendo.id)
                    // Respostas que ainda não foram abertas: a lista local só teria a nova; busca as existentes no servidor.
                    val naoCarregadas = _estado.value.respostas[raiz] == null && (_estado.value.comentarios.firstOrNull { it.id == raiz }?.respostas ?: 0) > 0
                    _estado.update { e ->
                        e.copy(
                            enviando = false, abertos = e.abertos + raiz,
                            comentarios = e.comentarios.map { if (it.id == raiz) it.copy(respostas = it.respostas + 1) else it },
                            respostas = if (naoCarregadas) e.respostas else e.respostas + (raiz to (e.respostas[raiz].orEmpty() + novo)),
                        )
                    }
                    if (naoCarregadas) carregarRespostas(raiz, null)
                }
                aoMudarContagem(+1)
                aoEnviar()
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(enviando = false, aviso = Mensagens.dePost(e)) }
            }
        }
    }

    /** Comentário de primeiro nível ao qual [id] pertence (o próprio, se já for de primeiro nível). */
    private fun raizDe(id: String): String =
        _estado.value.respostas.entries.firstOrNull { (_, lista) -> lista.any { it.id == id } }?.key ?: id

    /** Abre ou fecha as respostas de um comentário; na primeira abertura, busca a primeira página. */
    fun alternarRespostas(id: String) {
        val e = _estado.value
        if (id in e.abertos) { _estado.update { it.copy(abertos = it.abertos - id) }; return }
        _estado.update { it.copy(abertos = it.abertos + id) }
        if (e.respostas[id] == null) carregarRespostas(id, null)
    }

    fun maisRespostas(id: String) {
        val cursor = _estado.value.respostasProximo[id] ?: return
        carregarRespostas(id, cursor)
    }

    private fun carregarRespostas(id: String, cursor: CursorFeed?) {
        if (id in _estado.value.carregandoRespostas) return
        _estado.update { it.copy(carregandoRespostas = it.carregandoRespostas + id) }
        viewModelScope.launch {
            try {
                val p = fonte.respostas(id, cursor)
                _estado.update { e ->
                    val base = if (cursor == null) emptyList() else e.respostas[id].orEmpty()
                    val vistos = base.mapTo(HashSet()) { it.id }
                    e.copy(
                        respostas = e.respostas + (id to (base + p.comentarios.filter { it.id !in vistos })),
                        respostasProximo = if (p.proximo != null) e.respostasProximo + (id to p.proximo) else e.respostasProximo - id,
                        carregandoRespostas = e.carregandoRespostas - id,
                    )
                }
                completarReacoes(p.comentarios.map { it.id })
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(carregandoRespostas = it.carregandoRespostas - id, abertos = it.abertos - id, aviso = Mensagens.dePost(e)) }
            }
        }
    }

    // --- Figurinhas ---

    private val _figurinhas = MutableStateFlow(EstadoFigurinhas())
    val figurinhas: StateFlow<EstadoFigurinhas> = _figurinhas.asStateFlow()
    private var jobFigurinhas: kotlinx.coroutines.Job? = null

    fun abrirFigurinhas() { _figurinhas.update { EstadoFigurinhas(minhas = it.minhas) }; carregarFigurinhas(null) }

    fun trocarAbaFigurinhas(minhas: Boolean) {
        _figurinhas.update { EstadoFigurinhas(minhas = minhas) }
        carregarFigurinhas(null)
    }

    fun maisFigurinhas() {
        val e = _figurinhas.value
        val cursor = e.proximo ?: return
        if (!e.carregando) carregarFigurinhas(cursor)
    }

    private fun carregarFigurinhas(cursor: CursorFeed?) {
        val minhas = _figurinhas.value.minhas
        jobFigurinhas?.cancel()
        _figurinhas.update { it.copy(carregando = true, erro = null) }
        jobFigurinhas = viewModelScope.launch {
            try {
                val p = fonte.listarFigurinhas(minhas, cursor)
                _figurinhas.update { e ->
                    if (e.minhas != minhas) return@update e
                    val base = if (cursor == null) emptyList() else e.itens
                    val vistos = base.mapTo(HashSet()) { it.id }
                    e.copy(itens = base + p.itens.filter { it.id !in vistos }, proximo = p.proximo, carregando = false)
                }
            } catch (e: ErroApi) {
                expirou(e)
                _figurinhas.update { it.copy(carregando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    /** Cria a figurinha a partir da imagem escolhida (WebP até 100 KB com transparência) ou reaproveita a que já existe. */
    fun criarFigurinha(origem: String, som: ByteArray?, aoCriada: (FigurinhaApp) -> Unit) {
        val proc = processador ?: return
        if (_figurinhas.value.criando) return
        _figurinhas.update { it.copy(criando = true, erro = null) }
        viewModelScope.launch {
            try {
                val img = proc.preparar(origem)
                if (img == null || img.bytes.size > 102_400) {
                    _figurinhas.update { it.copy(criando = false, erro = "Não foi possível usar essa imagem. Use PNG, JPEG ou WebP.") }
                    return@launch
                }
                val f = fonte.criarFigurinha(img.bytes, som)
                _figurinhas.update { it.copy(criando = false) }
                aoCriada(f)
            } catch (e: ErroApi) {
                expirou(e)
                _figurinhas.update { it.copy(criando = false, erro = Mensagens.dePost(e)) }
            }
        }
    }

    private val reagindo = HashSet<String>()

    /** Busca à parte as reações dos comentários carregados; se falhar, ficam sem reações na tela. */
    private fun completarReacoes(ids: List<String>) {
        if (ids.isEmpty()) return
        viewModelScope.launch {
            val mapa = try { fonte.reacoesDeComentarios(ids.take(50)) } catch (e: ErroApi) { return@launch }
            for ((id, r) in mapa) if (id !in reagindo) alterarComentario(id) { it.copy(reacoes = r.contagens, minhaReacao = r.minha) }
        }
    }

    private fun alterarComentario(id: String, f: (ComentarioApp) -> ComentarioApp) = _estado.update { e ->
        e.copy(
            comentarios = e.comentarios.map { if (it.id == id) f(it) else it },
            respostas = e.respostas.mapValues { (_, l) -> l.map { if (it.id == id) f(it) else it } },
        )
    }

    /** Botão principal do comentário: tira a minha reação ou reage com coração. */
    fun alternarReacaoComentario(id: String, atual: String?) = reagirComentario(id, if (atual != null) null else Reacao.CORACAO, atual)

    /** Reage (ou, com [escolhida] nula, tira) com resposta imediata; a falha desfaz. Escolher a mesma reação tira. */
    fun reagirComentario(id: String, escolhida: Reacao?, atual: String?) {
        if (!reagindo.add(id)) return
        val nova = if (escolhida != null && atual == escolhida.codigo) null else escolhida
        val antes = (_estado.value.comentarios + _estado.value.respostas.values.flatten()).firstOrNull { it.id == id }
        alterarComentario(id) {
            val r = ResumoReacoes(it.reacoes, it.minhaReacao).trocar(nova?.codigo)
            it.copy(reacoes = r.contagens, minhaReacao = nova?.codigo)
        }
        viewModelScope.launch {
            try {
                if (nova == null) fonte.removerReacaoComentario(id) else fonte.reagirComentario(id, nova)
            } catch (e: ErroApi) {
                expirou(e)
                if (antes != null) alterarComentario(id) { it.copy(reacoes = antes.reacoes, minhaReacao = antes.minhaReacao) }
                _estado.update { it.copy(aviso = Mensagens.dePost(e)) }
            } finally {
                reagindo.remove(id)
            }
        }
    }

    fun apagar(id: String) {
        viewModelScope.launch {
            try {
                fonte.removerComentario(id)
                // Apagar um comentário leva as respostas junto (o banco faz o mesmo): o contador do post cai por todas.
                val removidos = 1 + (_estado.value.comentarios.firstOrNull { it.id == id }?.respostas ?: 0)
                _estado.update { e ->
                    val raiz = raizDe(id)
                    if (raiz == id) {
                        e.copy(
                            comentarios = e.comentarios.filter { it.id != id }, respostas = e.respostas - id,
                            respostasProximo = e.respostasProximo - id, abertos = e.abertos - id, aviso = "Comentário excluído.",
                        )
                    } else {
                        e.copy(
                            comentarios = e.comentarios.map { if (it.id == raiz) it.copy(respostas = (it.respostas - 1).coerceAtLeast(0)) else it },
                            respostas = e.respostas + (raiz to e.respostas[raiz].orEmpty().filter { it.id != id }), aviso = "Comentário excluído.",
                        )
                    }
                }
                aoMudarContagem(-removidos)
            } catch (e: ErroApi) {
                expirou(e)
                _estado.update { it.copy(aviso = Mensagens.dePost(e)) }
            }
        }
    }

    /** Edita o texto de um comentário meu (até 30 minutos depois de publicar). [aoConcluir] roda só se o servidor aceitou. */
    fun editar(id: String, bruto: String, aoConcluir: () -> Unit) {
        val atual = (_estado.value.comentarios + _estado.value.respostas.values.flatten()).firstOrNull { it.id == id } ?: return
        val texto = bruto.trim()
        if (!(texto.isEmpty() && atual.figurinhaId != null) && !Validacao.textoComentario(texto)) {
            _estado.update { it.copy(aviso = "Escreva de 1 a 500 caracteres, sem caracteres de controle.") }
            return
        }
        viewModelScope.launch {
            try {
                fonte.editarComentario(id, texto)
                if (texto != atual.texto) alterarComentario(id) { it.copy(texto = texto, editadoEm = agoraIso()) }
                aoConcluir()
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

    private companion object {
        val TRECHO_MENCAO = Regex("(?:^|(?<=\\s))@([a-z0-9_.]{0,30})$", RegexOption.IGNORE_CASE)
    }
}
