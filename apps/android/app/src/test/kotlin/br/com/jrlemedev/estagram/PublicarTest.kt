package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.imagem.GeometriaImagem
import br.com.jrlemedev.estagram.imagem.ProcessadorImagem
import br.com.jrlemedev.estagram.publicar.PublicarViewModel
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FontePublicar
import br.com.jrlemedev.estagram.rede.ImagemParaPublicar
import br.com.jrlemedev.estagram.rede.ImagemPreparada
import br.com.jrlemedev.estagram.rede.SugestaoMencao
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

class PublicarTest {
    private lateinit var servidor: MockWebServer
    private val usuario = "11111111-1111-4111-8111-111111111111"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, usuario)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun img() = ImagemParaPublicar(ImagemPreparada(byteArrayOf(1, 2, 3), 800, 600), "foto")

    // --- Geometria ---
    @Test fun `reduz mantendo proporcao e nunca amplia`() {
        assertEquals(800 to 600, GeometriaImagem.reduzir(800, 600))
        assertEquals(1600 to 900, GeometriaImagem.reduzir(3200, 1800))
        assertEquals(900 to 1600, GeometriaImagem.reduzir(1800, 3200))
        assertEquals(1600 to 1, GeometriaImagem.reduzir(100000, 1))
    }
    @Test fun `amostragem e potencia de dois e deixa o lado maior acima do limite`() {
        assertEquals(1, GeometriaImagem.amostragem(1600, 1200))
        assertEquals(2, GeometriaImagem.amostragem(3200, 2400))
        assertEquals(4, GeometriaImagem.amostragem(6400, 4800))
    }
    @Test fun `so jpeg png e webp dentro do limite de pixels`() {
        assertTrue(GeometriaImagem.aceita(4000, 3000, "image/jpeg"))
        assertFalse(GeometriaImagem.aceita(100, 100, "image/gif"))
        assertFalse(GeometriaImagem.aceita(100, 100, "image/svg+xml"))
        assertFalse(GeometriaImagem.aceita(100, 100, null))
        assertFalse(GeometriaImagem.aceita(0, 100, "image/png"))
        assertFalse(GeometriaImagem.aceita(10000, 10000, "image/png"))
    }

    // --- API ---
    @Test fun `publicar sobe cada imagem com caminho gerado e depois chama a funcao do banco`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("{}")); servidor.enqueue(MockResponse().setBody("{}")); servidor.enqueue(MockResponse().setBody("{}"))
        api().publicar("oi @ana", listOf(img(), img()))
        val u0 = servidor.takeRequest(); val u1 = servidor.takeRequest(); val rpc = servidor.takeRequest()
        val re = Regex("^/storage/v1/object/posts/$usuario/[0-9a-f-]{36}/([01])\\.webp$")
        assertTrue(u0.path!!, re.matches(u0.path!!)); assertTrue(re.matches(u1.path!!))
        assertEquals("false", u0.getHeader("x-upsert"))
        assertEquals("image/webp", u0.getHeader("Content-Type"))
        assertEquals("/rest/v1/rpc/publicar_post", rpc.path)
        val corpo = rpc.body.readUtf8()
        assertTrue(corpo.contains("oi @ana") && corpo.contains("\"largura\":800") && corpo.contains("\"alt\":\"foto\""))
    }

    @Test fun `falha do banco apaga as imagens ja enviadas`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("{}"))
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"message":"limite_posts"}"""))
        servidor.enqueue(MockResponse().setBody("[]"))
        try { api().publicar("x", listOf(img())); fail() } catch (e: ErroApi) { assertEquals("limite_posts", e.codigo) }
        servidor.takeRequest(); servidor.takeRequest()
        val apagar = servidor.takeRequest()
        assertEquals("DELETE", apagar.method)
        assertEquals("/storage/v1/object/posts", apagar.path)
        assertTrue(apagar.body.readUtf8().contains("$usuario/"))
    }

    @Test fun `mais de quatro imagens nem chegam a rede`() = runBlocking {
        try { api().publicar("x", List(5) { img() }); fail() } catch (_: IllegalArgumentException) { }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `consulta de mencao fora do formato nao vai ao servidor`() = runBlocking {
        assertTrue(api().sugerirMencoes("A b;--").isEmpty())
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `sugestoes sao lidas do banco`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("""[{"usuario":"ana","nome":"Ana","eu_sigo":true}]"""))
        val r = api().sugerirMencoes("an")
        assertEquals("ana", r.single().usuario)
        assertTrue(r.single().sigo)
    }

    // --- ViewModel ---
    private class FonteFalsa : FontePublicar {
        var publicados = mutableListOf<Pair<String, Int>>()
        var erro: ErroApi? = null
        var sugestoes = listOf(SugestaoMencao("ana", "Ana"))
        var consultas = mutableListOf<String>()
        override suspend fun publicar(texto: String, imagens: List<ImagemParaPublicar>) {
            erro?.let { throw it }
            publicados += texto to imagens.size
        }
        override suspend fun sugerirMencoes(consulta: String): List<SugestaoMencao> { consultas += consulta; return sugestoes }
    }
    private class ProcessadorFalso : ProcessadorImagem {
        override suspend fun preparar(origem: String): ImagemPreparada? =
            if (origem.endsWith("ruim")) null else ImagemPreparada(byteArrayOf(1), 10, 10)
    }
    private fun vm(f: FonteFalsa = FonteFalsa(), expirou: () -> Unit = {}) = PublicarViewModel(f, ProcessadorFalso(), expirou, espera = {})

    @Test fun `limita a quatro imagens e avisa quando uma e invalida`() {
        val m = vm()
        m.adicionar(listOf("content://a", "content://b", "content://c", "content://d", "content://e"))
        assertEquals(4, m.estado.value.imagens.size)
        m.adicionar(listOf("content://f"))
        assertEquals(4, m.estado.value.imagens.size)
        assertNotNull(m.estado.value.erro)
        val n = vm(); n.adicionar(listOf("content://ruim"))
        assertTrue(n.estado.value.imagens.isEmpty()); assertNotNull(n.estado.value.erro)
    }

    @Test fun `publicar vazio, texto grande e alt grande sao barrados no cliente`() {
        val f = FonteFalsa(); val m = vm(f)
        m.publicar {}; assertNotNull(m.estado.value.erro)
        m.mudarTexto("a".repeat(281)); m.publicar {}; assertNotNull(m.estado.value.erro)
        m.mudarTexto("ok"); m.adicionar(listOf("content://a"))
        m.mudarAlt(m.estado.value.imagens.single().chave, "x".repeat(201)); m.publicar {}
        assertTrue(f.publicados.isEmpty())
    }

    @Test fun `publicar com sucesso limpa o formulario e avisa a tela`() {
        val f = FonteFalsa(); val m = vm(f); var fim = false
        m.mudarTexto("  olá  "); m.adicionar(listOf("content://a"))
        m.publicar { fim = true }
        assertTrue(fim); assertEquals(listOf("olá" to 1), f.publicados)
        assertEquals("", m.estado.value.texto); assertTrue(m.estado.value.imagens.isEmpty()); assertFalse(m.estado.value.enviando)
    }

    @Test fun `erro do banco vira mensagem fixa e mantem o que foi digitado`() {
        val f = FonteFalsa().apply { erro = ErroApi(ErroApi.Tipo.SERVIDOR, "limite_posts") }
        val m = vm(f); m.mudarTexto("meu post"); m.publicar {}
        assertEquals("meu post", m.estado.value.texto)
        assertEquals("Você atingiu o limite de publicações por hora. Tente de novo mais tarde.", m.estado.value.erro)
        assertFalse(m.estado.value.enviando)
    }

    @Test fun `sessao expirada ao publicar chama a saida`() {
        var saiu = 0
        val m = vm(FonteFalsa().apply { erro = ErroApi(ErroApi.Tipo.SESSAO_EXPIRADA) }, { saiu++ })
        m.mudarTexto("x"); m.publicar {}
        assertEquals(1, saiu)
    }

    @Test fun `digitar arroba busca sugestoes e escolher troca so o trecho final`() {
        val f = FonteFalsa(); val m = vm(f)
        m.mudarTexto("oi @An")
        assertEquals(listOf("an"), f.consultas)
        assertEquals("ana", m.estado.value.sugestoes.single().usuario)
        m.escolherSugestao("ana")
        assertEquals("oi @ana ", m.estado.value.texto)
        assertTrue(m.estado.value.sugestoes.isEmpty())
    }

    @Test fun `email no meio do texto nao dispara sugestao`() {
        val f = FonteFalsa(); val m = vm(f)
        m.mudarTexto("fale com a@b"); m.mudarTexto("só @")
        assertTrue(f.consultas.isEmpty())
    }
}
