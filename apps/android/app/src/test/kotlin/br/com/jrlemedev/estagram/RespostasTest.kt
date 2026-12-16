package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.notificacoes.TextoNotificacao
import br.com.jrlemedev.estagram.post.PostViewModel
import br.com.jrlemedev.estagram.rede.ComentarioApp
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FontePosts
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.rede.NotificacaoApp
import br.com.jrlemedev.estagram.rede.PaginaComentarios
import br.com.jrlemedev.estagram.rede.PerfilApp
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
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

class RespostasTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val post = "22222222-2222-4222-8222-222222222222"
    private val c1 = "33333333-3333-4333-8333-333333333333"
    private val r1 = "44444444-4444-4444-8444-444444444444"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }

    // --- API ---
    @Test fun `responder manda o comentario de origem e comentar comum nao manda`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("null")); servidor.enqueue(MockResponse().setBody("null"))
        api().responder(r1, post, "oi", c1)
        val resp = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/comentar", resp.path)
        assertTrue(resp.body.readUtf8().contains("\"p_resposta_a\":\"$c1\""))
        api().comentar(r1, post, "oi")
        assertFalse(servidor.takeRequest().body.readUtf8().contains("p_resposta_a"))
    }

    @Test fun `respostas usa listar_respostas, pagina e valida o id`() = runBlocking {
        val linha = """{"id":"$r1","texto":"t","criado_em":"2026-01-01T00:00:00Z","autor_id":"$eu","autor_usuario":"ana","autor_nome":"Ana","eh_meu":true,"respostas":0}"""
        servidor.enqueue(MockResponse().setBody("[$linha,$linha]"))
        val p = api().respostas(c1, null, tamanho = 1)
        assertEquals("/rest/v1/rpc/listar_respostas", servidor.takeRequest().path)
        assertEquals(1, p.comentarios.size); assertNotNull(p.proximo)
        try { api().respostas("x", null); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `comentario sem o campo respostas continua valido`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("""[{"id":"$c1","texto":"t","criado_em":"2026-01-01T00:00:00Z","autor_id":"$eu","autor_usuario":"ana","autor_nome":"Ana","eh_meu":false}]"""))
        assertEquals(0, api().comentarios(post, null).comentarios.single().respostas)
    }

    @Test fun `notificacao de resposta tem frase propria`() {
        val n = NotificacaoApp("n", "resposta", 1, "2026-01-01T00:00:00Z", false, "bob", "Bob", post, null, "ola", null)
        assertEquals("Bob (@bob) respondeu ao seu comentário", TextoNotificacao.montar(n).frase)
    }

    // --- ViewModel ---
    private fun cm(id: String, respostas: Int = 0) = ComentarioApp(id, "t$id", "2026-01-01T00:00:00Z", "a", "bob", "Bob", false, respostas)

    private class Fonte(val raiz: ComentarioApp, val replies: MutableList<ComentarioApp>) : FontePosts {
        var contagem = 0; var respondeuA: String? = null; var removidos = mutableListOf<String>(); var erro: ErroApi? = null
        override suspend fun curtir(postId: String) = 0
        override suspend fun descurtir(postId: String) = 0
        override suspend fun comentarios(postId: String, cursor: CursorFeed?, tamanho: Int) = PaginaComentarios(listOf(raiz), null)
        override suspend fun comentar(id: String, postId: String, texto: String) {}
        override suspend fun responder(id: String, postId: String, texto: String, respostaA: String) { erro?.let { throw it }; respondeuA = respostaA }
        override suspend fun respostas(comentarioId: String, cursor: CursorFeed?, tamanho: Int) = PaginaComentarios(replies.toList(), null)
        override suspend fun removerComentario(id: String) { removidos += id }
        override suspend fun editarPost(id: String, texto: String) {}
        override suspend fun removerPost(id: String) {}
        override suspend fun denunciar(tipo: String, alvo: String, motivo: MotivoDenuncia, detalhe: String?) {}
    }

    private fun vm(f: Fonte, delta: MutableList<Int>) =
        PostViewModel(f, "p", PerfilApp("u-1", "ana", "Ana", "membro", "ativo"), { delta += it }, {})

    @Test fun `abrir respostas busca uma vez e ocultar nao apaga`() {
        val f = Fonte(cm("c", 1), mutableListOf(cm("r")))
        val m = vm(f, mutableListOf())
        m.alternarRespostas("c")
        assertEquals(listOf("r"), m.estado.value.respostas["c"]!!.map { it.id }); assertTrue("c" in m.estado.value.abertos)
        m.alternarRespostas("c"); assertFalse("c" in m.estado.value.abertos)
        f.replies.clear(); m.alternarRespostas("c")
        assertEquals(1, m.estado.value.respostas["c"]!!.size)
    }

    @Test fun `responder a uma resposta vai para a raiz e conta no post`() {
        val f = Fonte(cm("c", 1), mutableListOf(cm("r")))
        val delta = mutableListOf<Int>(); val m = vm(f, delta)
        m.alternarRespostas("c")
        var fim = false
        m.comentar("  minha resposta ", m.estado.value.respostas["c"]!!.first()) { fim = true }
        assertTrue(fim); assertEquals("r", f.respondeuA)
        val e = m.estado.value
        assertEquals(2, e.comentarios.single().respostas); assertEquals(2, e.respostas["c"]!!.size); assertEquals(listOf(1), delta)
    }

    @Test fun `apagar comentario leva as respostas e desconta todas do post`() {
        val f = Fonte(cm("c", 3), mutableListOf())
        val delta = mutableListOf<Int>(); val m = vm(f, delta)
        m.apagar("c")
        assertTrue(m.estado.value.comentarios.isEmpty()); assertEquals(listOf(-4), delta)
    }

    @Test fun `apagar uma resposta diminui a contagem do comentario`() {
        val f = Fonte(cm("c", 1), mutableListOf(cm("r")))
        val delta = mutableListOf<Int>(); val m = vm(f, delta)
        m.alternarRespostas("c"); m.apagar("r")
        assertEquals(0, m.estado.value.comentarios.single().respostas); assertTrue(m.estado.value.respostas["c"]!!.isEmpty()); assertEquals(listOf(-1), delta)
    }

    @Test fun `erro ao responder nao altera a lista`() {
        val f = Fonte(cm("c"), mutableListOf()).apply { erro = ErroApi(ErroApi.Tipo.SERVIDOR, "comentario_nao_encontrado") }
        val delta = mutableListOf<Int>(); val m = vm(f, delta)
        m.comentar("oi", m.estado.value.comentarios.single()) {}
        assertEquals("Este comentário não está mais disponível.", m.estado.value.aviso)
        assertTrue(delta.isEmpty()); assertEquals(0, m.estado.value.comentarios.single().respostas); assertFalse(m.estado.value.enviando)
    }
}
