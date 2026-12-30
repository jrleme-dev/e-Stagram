package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.design.EstagramTemasPost
import br.com.jrlemedev.estagram.design.NoTema
import br.com.jrlemedev.estagram.imagem.ProcessadorImagem
import br.com.jrlemedev.estagram.publicar.PublicarViewModel
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FontePublicar
import br.com.jrlemedev.estagram.rede.ImagemParaPublicar
import br.com.jrlemedev.estagram.rede.ImagemPreparada
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.SugestaoMencao
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.Sessao
import br.com.jrlemedev.estagram.sessao.dePost
import br.com.jrlemedev.estagram.ui.TemposTema
import br.com.jrlemedev.estagram.ui.corDeHex
import br.com.jrlemedev.estagram.ui.quadroCorrida
import br.com.jrlemedev.estagram.ui.quadroDaAnimacao
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.Json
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

/** Ticket 68d: catálogo de temas de post (gerado), corpo das chamadas, regras do formulário e quadros da animação. */
class TemasPostTest {
    private lateinit var servidor: MockWebServer
    private val usuario = "11111111-1111-4111-8111-111111111111"
    private val post = "22222222-2222-4222-8222-222222222222"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, usuario)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }

    // --- Catálogo ---
    @Test fun `catalogo tem os 10 temas com cor clara e escura validas`() {
        val ids = EstagramTemasPost.todos.map { it.id }
        assertEquals(
            listOf("academia", "corrida", "natacao", "churrasco", "carnaval", "futebol", "aniversario", "viagem", "cafe", "musica"), ids,
        )
        assertEquals(ids.size, ids.toSet().size)
        for (t in EstagramTemasPost.todos) {
            assertNotNull(t.id, corDeHex(t.corClaro)); assertNotNull(t.id, corDeHex(t.corEscuro))
            assertTrue(t.nome.isNotBlank() && t.selo.isNotBlank() && t.motivo.isNotEmpty() && t.grafismo.isNotEmpty())
            assertTrue(t.grafismoOpacidade in 0.1f..0.35f)
        }
        assertEquals(3, EstagramTemasPost.APLICACOES); assertEquals(24, EstagramTemasPost.HORAS)
    }

    @Test fun `tema desconhecido ou nulo vira post normal`() {
        assertNull(EstagramTemasPost.porId(null)); assertNull(EstagramTemasPost.porId("")); assertNull(EstagramTemasPost.porId("natal"))
        assertEquals("Corrida", EstagramTemasPost.porId("corrida")!!.nome)
    }

    @Test fun `a arte so tem formas desenhaveis e animacoes conhecidas`() {
        val conhecidas = setOf("subir", "cair", "flutuar", "quicar", "ondular", "erguer", "cruzar")
        fun confere(nos: List<NoTema>) {
            for (n in nos) if (n is NoTema.Grupo) { assertTrue(n.anim in conhecidas || n.anim == null); confere(n.c) }
        }
        EstagramTemasPost.todos.forEach { confere(it.motivo); confere(it.grafismo) }
    }

    @Test fun `post antigo sem tema e tema desconhecido continuam validos`() {
        val json = Json { ignoreUnknownKeys = true }
        val base = """{"id":"$post","texto":"t","criado_em":"2026-01-01T10:00:00Z","autor_id":"$usuario","autor_usuario":"ana","autor_nome":"Ana"%s}"""
        assertNull(json.decodeFromString<PostFeed>(base.format("")).tema)
        assertEquals("academia", json.decodeFromString<PostFeed>(base.format(""","tema":"academia"""")).tema)
        // Id de uma versão mais nova do catálogo: lê, mas o catálogo não o conhece e o cartão sai normal.
        assertNull(EstagramTemasPost.porId(json.decodeFromString<PostFeed>(base.format(""","tema":"futuro"""")).tema))
    }

    // --- Chamadas ---
    @Test fun `publicar com tema manda p_tema e sem tema nao manda`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("{}")); servidor.enqueue(MockResponse().setBody("{}"))
        api().publicar("oi", emptyList(), "futebol")
        api().publicar("oi", emptyList())
        val com = servidor.takeRequest().body.readUtf8(); val sem = servidor.takeRequest().body.readUtf8()
        assertTrue(com, com.contains("\"p_tema\":\"futebol\""))
        assertFalse(sem, sem.contains("p_tema"))
    }

    @Test fun `tema fora do catalogo nem chega a rede`() = runBlocking {
        try { api().publicar("oi", emptyList(), "natal"); fail() } catch (_: IllegalArgumentException) { }
        try { api().editarPost(post, "oi", "natal", true); fail() } catch (_: IllegalArgumentException) { }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `editar so mexe no tema quando pedido e tirar manda sem p_tema`() = runBlocking {
        repeat(3) { servidor.enqueue(MockResponse().setBody("null")) }
        api().editarPost(post, "novo")
        api().editarPost(post, "novo", "cafe", true)
        api().editarPost(post, "novo", null, true)
        val a = servidor.takeRequest().body.readUtf8(); val b = servidor.takeRequest().body.readUtf8(); val c = servidor.takeRequest().body.readUtf8()
        assertFalse(a, a.contains("p_tema") || a.contains("p_mudar_tema"))
        assertTrue(b, b.contains("\"p_mudar_tema\":true") && b.contains("\"p_tema\":\"cafe\""))
        assertTrue(c, c.contains("\"p_mudar_tema\":true") && !c.contains("p_tema\""))
    }

    @Test fun `erros do tema viram mensagens em portugues e o teto vem do catalogo`() {
        for (codigo in listOf("tema_invalido", "tema_indisponivel", "limite_temas")) {
            assertTrue(codigo in SupabaseApi.CODIGOS_DO_BANCO)
            val msg = Mensagens.dePost(ErroApi(ErroApi.Tipo.SERVIDOR, codigo))
            assertNotEquals(codigo, msg); assertFalse(msg.contains("_"))
        }
        assertTrue(Mensagens.dePost(ErroApi(ErroApi.Tipo.SERVIDOR, "limite_temas")).contains("3"))
    }

    // --- ViewModel de publicar ---
    private class Fonte : FontePublicar {
        val temas = mutableListOf<String?>()
        val temasDeEnquete = mutableListOf<String?>()
        override suspend fun publicarComEnquete(texto: String, opcoes: List<String>, duracaoMin: Int, tema: String?) { temasDeEnquete += tema }
        override suspend fun publicar(texto: String, imagens: List<ImagemParaPublicar>) { temas += null }
        override suspend fun publicar(texto: String, imagens: List<ImagemParaPublicar>, tema: String?) { temas += tema }
        override suspend fun sugerirMencoes(consulta: String) = emptyList<SugestaoMencao>()
    }
    private class Processador : ProcessadorImagem {
        override suspend fun preparar(origem: String) = ImagemPreparada(byteArrayOf(1), 10, 10)
    }
    private fun vm(f: Fonte = Fonte()) = PublicarViewModel(f, Processador(), {}, espera = {})

    @Test fun `escolher tema vai junto na publicacao e limpa depois`() {
        val f = Fonte(); val m = vm(f)
        m.mudarTexto("bora treinar"); m.escolherTema("academia")
        assertEquals("academia", m.estado.value.tema)
        var fim = false; m.publicar { fim = true }
        assertTrue(fim); assertEquals(listOf<String?>("academia"), f.temas); assertNull(m.estado.value.tema)
    }

    @Test fun `sem escolha publica sem tema e id desconhecido e ignorado`() {
        val f = Fonte(); val m = vm(f)
        m.mudarTexto("oi"); m.escolherTema("natal")
        assertNull(m.estado.value.tema)
        m.publicar {}
        assertEquals(listOf<String?>(null), f.temas)
    }

    @Test fun `criar enquete mantem o tema escolhido e publica com ele`() {
        val f = Fonte(); val m = vm(f)
        m.mudarTexto("Qual dia?"); m.escolherTema("musica"); m.alternarEnquete()
        assertEquals("musica", m.estado.value.tema)
        m.escolherTema("cafe")
        assertEquals("cafe", m.estado.value.tema)
        m.mudarOpcao(0, "Sexta"); m.mudarOpcao(1, "Sábado")
        m.publicar {}
        assertEquals(listOf<String?>("cafe"), f.temasDeEnquete); assertTrue(f.temas.isEmpty())
    }

    // --- Animação ---
    @Test fun `animacao para depois de dois ciclos e nao ha loop`() {
        for (anim in listOf("erguer", "ondular", "quicar", "cruzar", "flutuar", "subir", "cair")) {
            val ciclo = TemposTema.ciclo(anim, false)
            assertTrue(anim, ciclo * TemposTema.CICLOS + 1000 <= TemposTema.TOTAL_MS)
            val depois = quadroDaAnimacao(anim, ciclo * TemposTema.CICLOS + 1, ciclo, false)
            assertEquals(anim, 1f, depois.alfa); assertEquals(0f, depois.dy); assertEquals(0f, depois.giro)
            val meio = quadroDaAnimacao(anim, ciclo * 0.5f, ciclo, false)
            assertTrue(anim, meio.dy != 0f || meio.dx != 0f || meio.giro != 0f || meio.alfa != 1f)
        }
        assertEquals(0f, quadroCorrida(1300f * 2 + 1).dx)
        assertTrue(quadroCorrida(1300f * 0.35f).dx > 5f)
        // Antes do atraso do grupo, o desenho fica parado.
        assertEquals(0f, quadroDaAnimacao("erguer", -10f, 1800f, false).dy)
        // Musica: pulso cresce no pico e volta ao normal.
        assertTrue(quadroDaAnimacao("flutuar", 1200f * 0.35f, 1200f, true).escala > 1.08f)
        assertEquals(1f, quadroDaAnimacao("flutuar", 1200f * 2 + 5, 1200f, true).escala)
    }

    private fun assertNotEquals(a: Any?, b: Any?) = assertTrue("$a == $b", a != b)
}
