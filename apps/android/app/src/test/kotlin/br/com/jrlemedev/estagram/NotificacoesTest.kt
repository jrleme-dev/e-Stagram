package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.notificacoes.DestinoNotificacao
import br.com.jrlemedev.estagram.notificacoes.NotificacoesViewModel
import br.com.jrlemedev.estagram.notificacoes.TextoNotificacao
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteFeed
import br.com.jrlemedev.estagram.rede.FonteNotificacoes
import br.com.jrlemedev.estagram.rede.NotificacaoApp
import br.com.jrlemedev.estagram.rede.PaginaFeed
import br.com.jrlemedev.estagram.rede.PaginaNotificacoes
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Sessao
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class NotificacoesTest {
    private lateinit var servidor: MockWebServer
    private val uid = "11111111-1111-4111-8111-111111111111"
    private val postId = "22222222-2222-4222-8222-222222222222"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, uid)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun n(tipo: String, qtd: Int = 1, lida: Boolean = false, ator: String? = "ana", id: String = "n1", post: String? = postId, texto: String? = null) =
        NotificacaoApp(id = id, tipo = tipo, qtd = qtd, criadoEm = "2026-01-01T10:00:00Z", lida = lida, atorUsuario = ator, atorNome = ator?.replaceFirstChar { it.uppercase() },
            postId = post, postTrecho = "trecho do post", comentarioTrecho = "comentou isso", texto = texto)

    @Test fun `aviso de evento mostra o texto do banco e abre o evento`() {
        val ev = "55555555-5555-4555-8555-555555555555"
        val r = TextoNotificacao.montar(n("evento", ator = null, post = null, texto = "Amanhã às 10:00: «Casual Day» · Sede").copy(eventoId = ev))
        assertEquals("Amanhã às 10:00: «Casual Day» · Sede", r.frase)
        assertEquals(DestinoNotificacao.Evento(ev), r.destino)
        // id fora do formato não vira destino; sem texto, frase fixa
        val ruim = TextoNotificacao.montar(n("evento", ator = null, post = null, texto = null).copy(eventoId = "../x"))
        assertEquals("Aviso de evento", ruim.frase)
        assertEquals(DestinoNotificacao.Nenhum, ruim.destino)
    }

    // --- Frases ---
    @Test fun `frases por tipo e destino`() {
        assertEquals("Ana (@ana) começou a seguir você", TextoNotificacao.montar(n("seguidor")).frase)
        assertEquals(DestinoNotificacao.Perfil("ana"), TextoNotificacao.montar(n("seguidor")).destino)
        assertEquals("Ana (@ana) curtiu seu post", TextoNotificacao.montar(n("curtida")).frase)
        assertEquals("Ana (@ana) e mais 1 pessoa curtiram seu post", TextoNotificacao.montar(n("curtida", qtd = 2)).frase)
        assertEquals("Ana (@ana) e mais 4 pessoas curtiram seu post", TextoNotificacao.montar(n("curtida", qtd = 5)).frase)
        assertEquals(DestinoNotificacao.Post(postId), TextoNotificacao.montar(n("curtida")).destino)
        assertEquals("comentou isso", TextoNotificacao.montar(n("comentario")).trecho)
        assertEquals("Ana (@ana) marcou você em um post", TextoNotificacao.montar(n("mencao").copy(comentarioTrecho = null)).frase)
        assertEquals("Ana (@ana) enviou 3 Instants para você", TextoNotificacao.montar(n("instant", qtd = 3, post = null)).frase)
        assertEquals(DestinoNotificacao.Instants, TextoNotificacao.montar(n("instant", post = null)).destino)
    }

    @Test fun `reacao so aceita codigos conhecidos e conta removida tem frase propria`() {
        assertEquals("Ana (@ana) reagiu ao seu Instant: 🔥 (Fogo)", TextoNotificacao.montar(n("reacao_instant", texto = "fogo", post = null)).frase)
        assertEquals("Ana (@ana) reagiu ao seu Instant", TextoNotificacao.montar(n("reacao_instant", texto = "<script>", post = null)).frase)
        assertEquals("Uma conta removida curtiu seu post", TextoNotificacao.montar(n("curtida", ator = null)).frase)
    }

    @Test fun `aviso da administracao usa o texto, sem controle, e tipo novo nao quebra`() {
        assertEquals("Seu post foi removido", TextoNotificacao.montar(n("moderacao", ator = null, texto = "Seu post\u0000 foi removido")).frase.replace("  ", " ").replace("Seu post  foi", "Seu post foi"))
        assertEquals("Aviso da administração", TextoNotificacao.montar(n("tipo_do_futuro", texto = null)).frase)
    }

    @Test fun `ids e usuarios fora do formato nao viram destino`() {
        assertEquals(DestinoNotificacao.Nenhum, TextoNotificacao.montar(n("curtida", post = "../x")).destino)
        assertEquals(DestinoNotificacao.Nenhum, TextoNotificacao.montar(n("seguidor", ator = "a b")).destino)
    }

    // --- API ---
    @Test fun `listar manda cursor e devolve proxima pagina`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("""[{"id":"$postId","tipo":"seguidor","qtd":1,"criado_em":"2026-01-02T10:00:00Z","lida":false,"ator_usuario":"ana","ator_nome":"Ana"},{"id":"$uid","tipo":"curtida","qtd":2,"criado_em":"2026-01-01T10:00:00Z","lida":true}]"""))
        val p = api().listarNotificacoes(CursorFeed("2026-01-03T00:00:00Z", uid), 1)
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/listar_notificacoes", req.path)
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains("\"p_limite\":2") && corpo.contains("p_cursor_em"))
        assertEquals(1, p.itens.size); assertEquals(CursorFeed("2026-01-02T10:00:00Z", postId), p.proximo)
    }

    @Test fun `nao lidas e marcar tudo usam as funcoes do banco`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("7")); servidor.enqueue(MockResponse().setBody("null"))
        assertEquals(7, api().naoLidas()); api().marcarTodasLidas()
        assertEquals("/rest/v1/rpc/notificacoes_nao_lidas", servidor.takeRequest().path)
        assertEquals("/rest/v1/rpc/marcar_notificacoes_lidas", servidor.takeRequest().path)
    }

    @Test fun `post por id pede so aquele post e ignora outro id na resposta`() = runBlocking {
        val linha = { id: String -> """{"id":"$id","texto":"oi","criado_em":"2026-01-01T10:00:00Z","autor_id":"$uid","autor_usuario":"ana","autor_nome":"Ana"}""" }
        servidor.enqueue(MockResponse().setBody("[${linha(uid)}]"))
        assertNull(api().postPorId(postId))
        assertTrue(servidor.takeRequest().body.readUtf8().contains("\"p_post_id\":\"$postId\""))
        servidor.enqueue(MockResponse().setBody("[${linha(postId)}]"))
        assertNotNull(api().postPorId(postId))
    }

    // --- ViewModel ---
    private class Falsa : FonteNotificacoes {
        var itens = listOf<NotificacaoApp>(); var nao = 2; var erro: ErroApi? = null; var marcou = 0
        override suspend fun listarNotificacoes(cursor: CursorFeed?, tamanho: Int) = PaginaNotificacoes(itens, null)
        override suspend fun naoLidas() = nao
        override suspend fun marcarTodasLidas() { erro?.let { throw it }; marcou++ }
    }

    @Test fun `atualizar carrega e conta nao lidas, marcar zera e falha desfaz`() {
        val f = Falsa().apply { itens = listOf(n("seguidor", id = "a"), n("curtida", id = "b", lida = true)) }
        val m = NotificacoesViewModel(f, {})
        m.atualizar()
        assertEquals(2, m.estado.value.itens.size); assertEquals(2, m.estado.value.naoLidas)
        f.erro = ErroApi(ErroApi.Tipo.SERVIDOR, "limite_acoes")
        m.marcarTodasLidas()
        assertEquals(2, m.estado.value.naoLidas); assertFalse(m.estado.value.itens.first().lida)
        assertEquals("Muitas ações em pouco tempo. Aguarde um minuto.", m.estado.value.aviso)
        f.erro = null
        m.marcarTodasLidas()
        assertEquals(0, m.estado.value.naoLidas); assertTrue(m.estado.value.itens.all { it.lida }); assertEquals(1, f.marcou)
    }

    @Test fun `sessao expirada ao contar chama a saida`() {
        var saiu = 0
        val f = object : FonteNotificacoes {
            override suspend fun listarNotificacoes(cursor: CursorFeed?, tamanho: Int) = PaginaNotificacoes(emptyList(), null)
            override suspend fun naoLidas(): Int = throw ErroApi(ErroApi.Tipo.SESSAO_EXPIRADA)
            override suspend fun marcarTodasLidas() {}
        }
        NotificacoesViewModel(f, { saiu++ }).atualizarContador()
        assertEquals(1, saiu)
    }

    // --- Feed: abrir post por id ---
    private fun post(id: String) = PostFeed(id = id, texto = "t", criadoEm = "2026-01-01T10:00:00Z", autorId = uid, autorUsuario = "ana", autorNome = "Ana")
    private class FonteComPost(val achado: PostFeed?) : FonteFeed {
        override suspend fun feed(aba: AbaFeed, cursor: CursorFeed?, tamanho: Int) = PaginaFeed(emptyList(), null)
        override suspend fun postPorId(id: String) = achado
    }

    @Test fun `abrir post por id busca no servidor e guarda como avulso`() {
        val f = FeedViewModel(FonteComPost(post(postId)), {}, io = Dispatchers.Main)
        var aberto: String? = null
        f.abrirPostPorId(postId) { aberto = it }
        assertEquals(postId, aberto); assertEquals(postId, f.estado.value.avulso?.id)
        f.limparAvulso(); assertNull(f.estado.value.avulso)
    }

    @Test fun `post inexistente avisa e nao abre`() {
        val f = FeedViewModel(FonteComPost(null), {}, io = Dispatchers.Main)
        var aberto: String? = null
        f.abrirPostPorId(postId) { aberto = it }
        assertNull(aberto); assertEquals("Este post não está mais disponível.", f.estado.value.aviso)
    }
}
