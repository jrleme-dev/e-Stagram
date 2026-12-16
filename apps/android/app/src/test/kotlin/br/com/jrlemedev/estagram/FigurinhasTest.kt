package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.post.PostViewModel
import br.com.jrlemedev.estagram.rede.ComentarioApp
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FigurinhaApp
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
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.security.MessageDigest

class FigurinhasTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val post = "22222222-2222-4222-8222-222222222222"
    private val fig = "55555555-5555-4555-8555-555555555555"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }

    private fun sha(b: ByteArray) = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }

    @Test fun `figurinha nova consulta o hash, sobe o arquivo com o hash como nome e registra`() = runBlocking {
        val dados = ByteArray(2000) { (it % 251).toByte() }
        val hash = sha(dados)
        servidor.enqueue(MockResponse().setBody("null"))
        servidor.enqueue(MockResponse().setBody("""{"Key":"figurinhas/$hash.webp"}"""))
        servidor.enqueue(MockResponse().setBody("\"$fig\""))
        val f = api().criarFigurinha(dados)
        assertEquals(fig, f.id)
        assertEquals("$hash.webp", f.path)
        assertTrue(servidor.takeRequest().body.readUtf8().contains("\"p_hash\":\"$hash\""))
        val envio = servidor.takeRequest()
        assertEquals("/storage/v1/object/figurinhas/$hash.webp", envio.path)
        assertEquals("false", envio.getHeader("x-upsert"))
        val reg = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/registrar_figurinha", reg.path)
        assertTrue(reg.body.readUtf8().contains("\"p_animada\":false"))
    }

    @Test fun `figurinha com som sobe imagem e som, e registra com o hash e a extensao do som`() = runBlocking {
        val imagem = ByteArray(2000) { (it % 251).toByte() }
        val som = ByteArray(9000) { (it % 97).toByte() }
        val hI = sha(imagem); val hS = sha(som)
        servidor.enqueue(MockResponse().setBody("null"))
        servidor.enqueue(MockResponse().setBody("{}")); servidor.enqueue(MockResponse().setBody("{}"))
        servidor.enqueue(MockResponse().setBody("\"$fig\""))
        val f = api().criarFigurinha(imagem, som)
        assertEquals("som/$hS.m4a", f.somPath)
        assertTrue(servidor.takeRequest().body.readUtf8().contains("\"p_som_hash\":\"$hS\""))
        assertEquals("/storage/v1/object/figurinhas/$hI.webp", servidor.takeRequest().path)
        val envioSom = servidor.takeRequest()
        assertEquals("/storage/v1/object/figurinhas/som/$hS.m4a", envioSom.path)
        assertEquals("audio/mp4", envioSom.getHeader("Content-Type"))
        val reg = servidor.takeRequest().body.readUtf8()
        assertTrue(reg.contains("\"p_som_ext\":\"m4a\"") && reg.contains("\"p_som_hash\":\"$hS\""))
    }

    @Test fun `som acima de 40 KB ou minusculo nem sai do aparelho`() {
        for (tam in listOf(40_961, 3)) {
            try { runBlocking { api().criarFigurinha(ByteArray(500), ByteArray(tam)) }; fail() } catch (_: IllegalArgumentException) {}
        }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `baixar aceita o caminho do som e recusa extensao estranha`() = runBlocking {
        try { api().baixarFigurinha("som/" + "a".repeat(64) + ".exe"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `figurinha que ja existe e reaproveitada sem enviar arquivo`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("\"$fig\""))
        val f = api().criarFigurinha(ByteArray(500) { 7 })
        assertEquals(fig, f.id)
        assertEquals(1, servidor.requestCount)
    }

    @Test fun `arquivo maior que 100 KB nem sai do aparelho`() {
        try { runBlocking { api().criarFigurinha(ByteArray(102_401)) }; fail() } catch (_: IllegalArgumentException) {}
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `duplicado no envio (outra pessoa subiu igual) nao impede o registro`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("null"))
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"error":"Duplicate","message":"The resource already exists"}"""))
        servidor.enqueue(MockResponse().setBody("\"$fig\""))
        assertEquals(fig, api().criarFigurinha(ByteArray(300) { 3 }).id)
    }

    @Test fun `listar descarta caminho fora do formato e pagina`() = runBlocking {
        val ok = "a".repeat(64) + ".webp"
        servidor.enqueue(MockResponse().setBody(
            """[{"id":"$fig","path":"$ok","animada":true,"minha":false,"criado_em":"2026-01-02T00:00:00Z"},
               {"id":"$fig","path":"../x.webp","animada":false,"minha":true,"criado_em":"2026-01-01T00:00:00Z"}]""",
        ))
        val p = api().listarFigurinhas(false, CursorFeed("2026-02-01T00:00:00Z", fig), 30)
        assertEquals(1, p.itens.size)
        assertTrue(p.itens.single().animada)
        assertNull(p.proximo)
        val corpo = servidor.takeRequest().body.readUtf8()
        assertTrue(corpo.contains("\"p_minhas\":false") && corpo.contains("p_cursor_id"))
    }

    @Test fun `comentar com figurinha manda o id e valida os ids`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("null"))
        api().comentarComFigurinha("33333333-3333-4333-8333-333333333333", post, "", null, fig)
        val corpo = servidor.takeRequest().body.readUtf8()
        assertTrue(corpo.contains("\"p_figurinha_id\":\"$fig\"") && !corpo.contains("p_resposta_a"))
        try { api().comentarComFigurinha("x", post, "", null, fig); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `baixar recusa nome fora do formato do hash`() {
        try { runBlocking { api().baixarFigurinha("../segredo.webp") }; fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
        assertEquals(0, servidor.requestCount)
    }

    private class Fonte : FontePosts {
        var enviado: Triple<String, String?, String>? = null
        override suspend fun curtir(postId: String) = 1
        override suspend fun descurtir(postId: String) = 0
        override suspend fun comentarios(postId: String, cursor: CursorFeed?, tamanho: Int) = PaginaComentarios(emptyList(), null)
        override suspend fun comentar(id: String, postId: String, texto: String) { throw AssertionError("deveria usar a figurinha") }
        override suspend fun comentarComFigurinha(id: String, postId: String, texto: String, respostaA: String?, figurinhaId: String) {
            enviado = Triple(texto, respostaA, figurinhaId)
        }
        override suspend fun removerComentario(id: String) {}
        override suspend fun editarPost(id: String, texto: String) {}
        override suspend fun removerPost(id: String) {}
        override suspend fun denunciar(tipo: String, alvo: String, motivo: MotivoDenuncia, detalhe: String?) {}
    }

    @Test fun `comentario so com figurinha e aceito e aparece na lista`() {
        val f = Fonte()
        val vm = PostViewModel(f, "p", PerfilApp("u-1", "ana", "Ana", "membro", "ativo"), {}, {})
        var enviou = false
        vm.comentar("", null, FigurinhaApp(fig, "b".repeat(64) + ".webp", true, true)) { enviou = true }
        assertTrue(enviou)
        assertEquals("", f.enviado?.first)
        assertEquals(fig, f.enviado?.third)
        val c = vm.estado.value.comentarios.single()
        assertEquals(fig, c.figurinhaId)
        assertNotNull(c.figurinhaPath)
    }

    @Test fun `sem texto e sem figurinha continua recusado`() {
        val f = Fonte()
        val vm = PostViewModel(f, "p", PerfilApp("u-1", "ana", "Ana", "membro", "ativo"), {}, {})
        vm.comentar("   ", null, null) { fail() }
        assertNotNull(vm.estado.value.aviso)
        assertNull(f.enviado)
    }
}
