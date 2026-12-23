package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.post.PostViewModel
import br.com.jrlemedev.estagram.rede.ComentarioApp
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FontePosts
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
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
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

/** Ticket 60: editar comentário (30 minutos, só o autor; o banco decide) e resposta que aparece sem recarregar. */
class ComentarioEdicaoTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val c1 = "33333333-3333-4333-8333-333333333333"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }

    // --- API ---
    @Test fun `editarComentario chama a funcao do banco com id e texto`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("null"))
        api().editarComentario(c1, "novo texto")
        val r = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/editar_comentario", r.path)
        val corpo = r.body.readUtf8()
        assertTrue(corpo.contains("\"p_id\":\"$c1\"")); assertTrue(corpo.contains("\"p_texto\":\"novo texto\""))
    }

    @Test fun `editarComentario recusa id que nao e uuid sem chamar a rede`() = runBlocking {
        try { api().editarComentario("1; drop table", "x"); fail() } catch (_: Exception) {}
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `a lista traz editado_em e comentario antigo continua valido`() = runBlocking {
        val a = """{"id":"$c1","texto":"t","criado_em":"2026-01-01T00:00:00Z","autor_id":"$eu","autor_usuario":"ana","autor_nome":"Ana","eh_meu":true,"respostas":0,"editado_em":"2026-01-01T00:10:00Z"}"""
        val b = """{"id":"44444444-4444-4444-8444-444444444444","texto":"t","criado_em":"2026-01-01T00:00:00Z","autor_id":"$eu","autor_usuario":"ana","autor_nome":"Ana","eh_meu":true,"respostas":0}"""
        servidor.enqueue(MockResponse().setBody("[$a,$b]"))
        val p = api().comentarios("22222222-2222-4222-8222-222222222222", null)
        assertNotNull(p.comentarios[0].editadoEm); assertNull(p.comentarios[1].editadoEm)
    }

    // --- ViewModel ---
    private fun cm(id: String, respostas: Int = 0, ehMeu: Boolean = true) =
        ComentarioApp(id, "t$id", "2026-01-01T00:00:00Z", eu, "ana", "Ana", ehMeu, respostas)

    private class Fonte(val raiz: ComentarioApp, val replies: MutableList<ComentarioApp> = mutableListOf()) : FontePosts {
        var editado: Pair<String, String>? = null; var erro: ErroApi? = null; var buscouRespostas = 0
        override suspend fun curtir(postId: String) = 0
        override suspend fun descurtir(postId: String) = 0
        override suspend fun comentarios(postId: String, cursor: CursorFeed?, tamanho: Int) = PaginaComentarios(listOf(raiz), null)
        override suspend fun comentar(id: String, postId: String, texto: String) {}
        override suspend fun responder(id: String, postId: String, texto: String, respostaA: String) {
            // O servidor passa a ter a nova resposta junto das que já existiam.
            replies += ComentarioApp(id, texto, "2026-01-01T01:00:00Z", "u", "ana", "Ana", true)
        }
        override suspend fun respostas(comentarioId: String, cursor: CursorFeed?, tamanho: Int): PaginaComentarios { buscouRespostas++; return PaginaComentarios(replies.toList(), null) }
        override suspend fun removerComentario(id: String) {}
        override suspend fun editarComentario(id: String, texto: String) { erro?.let { throw it }; editado = id to texto }
        override suspend fun editarPost(id: String, texto: String) {}
        override suspend fun removerPost(id: String) {}
        override suspend fun denunciar(tipo: String, alvo: String, motivo: MotivoDenuncia, detalhe: String?) {}
    }

    private fun vm(f: Fonte) = PostViewModel(f, "p", PerfilApp(eu, "ana", "Ana", "membro", "ativo"), {}, {}, agoraIso = { "2026-01-01T00:20:00Z" })

    @Test fun `editar troca o texto, marca como editado e avisa o fim`() {
        val f = Fonte(cm("c")); val m = vm(f)
        var fim = false
        m.editar("c", "  texto novo  ") { fim = true }
        assertTrue(fim); assertEquals("c" to "texto novo", f.editado)
        val c = m.estado.value.comentarios.single()
        assertEquals("texto novo", c.texto); assertEquals("2026-01-01T00:20:00Z", c.editadoEm)
    }

    @Test fun `editar uma resposta atualiza a lista de respostas`() {
        val f = Fonte(cm("c", 1), mutableListOf(cm("r")))
        val m = vm(f)
        m.alternarRespostas("c")
        m.editar("r", "resposta nova") {}
        assertEquals("resposta nova", m.estado.value.respostas["c"]!!.single().texto)
        assertNotNull(m.estado.value.respostas["c"]!!.single().editadoEm)
    }

    @Test fun `texto invalido nao chama o servidor`() {
        val f = Fonte(cm("c")); val m = vm(f)
        var fim = false
        m.editar("c", "   ") { fim = true }
        assertFalse(fim); assertNull(f.editado)
        m.editar("c", "a".repeat(501)) { fim = true }
        assertFalse(fim); assertNull(f.editado); assertNotNull(m.estado.value.aviso)
    }

    @Test fun `prazo expirado mostra o aviso e nao altera o texto`() {
        val f = Fonte(cm("c")).apply { erro = ErroApi(ErroApi.Tipo.SERVIDOR, "janela_expirada") }
        val m = vm(f)
        var fim = false
        m.editar("c", "tarde demais") { fim = true }
        assertFalse(fim)
        assertEquals("O prazo de 30 minutos para editar já passou.", m.estado.value.aviso)
        assertEquals("tc", m.estado.value.comentarios.single().texto); assertNull(m.estado.value.comentarios.single().editadoEm)
    }

    @Test fun `texto igual nao marca como editado`() {
        val f = Fonte(cm("c")); val m = vm(f)
        m.editar("c", "tc") {}
        assertNull(m.estado.value.comentarios.single().editadoEm)
    }

    @Test fun `responder a comentario com respostas nao abertas traz as existentes sem duplicar`() {
        val f = Fonte(cm("c", 2), mutableListOf(cm("r1", ehMeu = false), cm("r2", ehMeu = false)))
        val m = vm(f)
        m.comentar("minha resposta", m.estado.value.comentarios.single()) {}
        val itens = m.estado.value.respostas["c"]!!
        assertEquals(3, itens.size); assertEquals(3, itens.map { it.id }.toSet().size)
        assertEquals(3, m.estado.value.comentarios.single().respostas); assertTrue("c" in m.estado.value.abertos)
        assertEquals(1, f.buscouRespostas)
    }

    @Test fun `responder a comentario sem respostas mostra a nova direto`() {
        val f = Fonte(cm("c", 0)); val m = vm(f)
        m.comentar("primeira", m.estado.value.comentarios.single()) {}
        assertEquals(1, m.estado.value.respostas["c"]!!.size); assertEquals(0, f.buscouRespostas)
    }
}
