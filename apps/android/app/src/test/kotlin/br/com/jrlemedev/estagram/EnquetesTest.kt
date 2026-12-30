package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.feed.LogicaEnquete
import br.com.jrlemedev.estagram.feed.LogicaEnquete.ResultadoOpcoes
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Sessao
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.time.Instant

class EnquetesTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val post = "22222222-2222-4222-8222-222222222222"
    private val o1 = "33333333-3333-4333-8333-333333333333"
    private val o2 = "44444444-4444-4444-8444-444444444444"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun json(c: String) = MockResponse().setResponseCode(200).setBody(c)
    private fun enquete(v1: String = "null", v2: String = "null", meu: String = "null") =
        """{"encerra_em":"2026-12-18T10:00:00+00:00","encerrada":false,"total":3,"meu_voto":$meu,
            "opcoes":[{"id":"$o1","posicao":1,"texto":"Sim","votos":$v1},{"id":"$o2","posicao":2,"texto":"Não","votos":$v2}]}"""

    // --- Lógica ---
    @Test fun `opcoes limpam espacos ignoram vazias e conferem as regras`() {
        assertEquals(ResultadoOpcoes.Ok(listOf("Sim", "Não talvez")), LogicaEnquete.validarOpcoes(listOf(" Sim ", "", "Não  talvez")))
        assertTrue(LogicaEnquete.validarOpcoes(listOf("só uma")) is ResultadoOpcoes.Erro)
        assertTrue(LogicaEnquete.validarOpcoes(listOf("a", "b", "c", "d", "e")) is ResultadoOpcoes.Erro)
        assertTrue(LogicaEnquete.validarOpcoes(listOf("Sim", "sim")) is ResultadoOpcoes.Erro)
        assertTrue(LogicaEnquete.validarOpcoes(listOf("Sim", "x".repeat(41))) is ResultadoOpcoes.Erro)
        assertTrue(LogicaEnquete.validarOpcoes(listOf("Sim", "x".repeat(40))) is ResultadoOpcoes.Ok)
        assertTrue(LogicaEnquete.validarOpcoes(listOf("Sim", "a\u0001b")) is ResultadoOpcoes.Erro)
        assertTrue(LogicaEnquete.validarOpcoes(listOf("Sim", "😀".repeat(40))) is ResultadoOpcoes.Ok)
    }

    @Test fun `percentuais somam cem`() {
        assertEquals(listOf(0, 0), LogicaEnquete.percentuais(listOf(0, 0)))
        assertEquals(listOf(34, 33, 33), LogicaEnquete.percentuais(listOf(1, 1, 1)))
        assertEquals(listOf(67, 33), LogicaEnquete.percentuais(listOf(2, 1)))
        assertEquals(100, LogicaEnquete.percentuais(listOf(5, 3, 7, 1)).sum())
        assertEquals(listOf(100, 0), LogicaEnquete.percentuais(listOf(4, 0)))
    }

    @Test fun `tempo restante`() {
        val t = Instant.parse("2026-12-17T10:00:00Z")
        assertEquals("Encerrada", LogicaEnquete.restante("2026-12-17T09:59:00+00:00", t))
        assertEquals("Encerra em 12 min", LogicaEnquete.restante("2026-12-17T10:12:00+00:00", t))
        assertEquals("Encerra em 3 h", LogicaEnquete.restante("2026-12-17T13:00:00Z", t))
        assertEquals("Encerra em 4 dias", LogicaEnquete.restante("2026-12-21T10:00:00Z", t))
        assertEquals("Encerrada", LogicaEnquete.restante("lixo", t))
    }

    // --- API ---
    @Test fun `enquetes dos posts manda os ids e descarta linhas malformadas`() = runBlocking {
        servidor.enqueue(json("""[{"post_id":"$post","enquete":${enquete()}},
            {"post_id":"nao-uuid","enquete":${enquete()}},
            {"post_id":"$eu","enquete":{"encerra_em":"2026-12-18T10:00:00Z","encerrada":false,"total":0,"opcoes":[{"id":"$o1","posicao":1,"texto":"só uma"}]}}]"""))
        val r = api().enquetesDosPosts(listOf(post, "lixo", eu))
        assertEquals(setOf(post), r.keys)
        assertFalse(r.getValue(post).resultadoVisivel)
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/enquetes_dos_posts", req.path)
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains(post) && corpo.contains(eu) && !corpo.contains("lixo"))
    }

    @Test fun `votar manda post e opcao e devolve o resultado visivel`() = runBlocking {
        servidor.enqueue(json(enquete("2", "1", "\"$o1\"")))
        val e = api().votarEnquete(post, o1)
        assertTrue(e.resultadoVisivel)
        assertEquals(o1, e.meuVoto)
        assertEquals(listOf(2, 1), e.opcoes.map { it.votos })
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/votar_enquete", req.path)
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains("\"p_post\":\"$post\"") && corpo.contains("\"p_opcao\":\"$o1\""))
    }

    @Test fun `votar recusa ids invalidos sem ir a rede e resposta fora do formato`() = runBlocking {
        try { api().votarEnquete("lixo", o1); fail("deveria recusar") } catch (_: ErroApi) { }
        assertEquals(0, servidor.requestCount)
        servidor.enqueue(json("""{"encerra_em":"2026-12-18T10:00:00Z","encerrada":false,"total":0,"opcoes":[]}"""))
        try { api().votarEnquete(post, o1); fail("deveria recusar") } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `erro do banco de enquete encerrada passa com o codigo`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"code":"P0001","message":"enquete_encerrada"}"""))
        try { api().votarEnquete(post, o1); fail("deveria falhar") } catch (e: ErroApi) { assertEquals("enquete_encerrada", e.codigo) }
    }

    @Test fun `publicar com enquete envia opcoes e duracao`() = runBlocking {
        servidor.enqueue(json("{}"))
        api().publicarComEnquete("Almoço?", listOf("Sim", "Não"), 1440)
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/publicar_post_com_enquete", req.path)
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains("\"p_opcoes\":[\"Sim\",\"Não\"]") && corpo.contains("\"p_duracao_min\":1440") && corpo.contains("Almoço?"))
        assertTrue(corpo, !corpo.contains("p_tema"))
    }

    @Test fun `publicar com enquete manda o tema escolhido e recusa tema fora do catalogo`() = runBlocking {
        servidor.enqueue(json("{}"))
        api().publicarComEnquete("Almoço?", listOf("Sim", "Não"), 1440, "cafe")
        val corpo = servidor.takeRequest().body.readUtf8()
        assertTrue(corpo, corpo.contains("\"p_tema\":\"cafe\""))
        try { api().publicarComEnquete("x", listOf("Sim", "Não"), 60, "natal"); fail() } catch (_: IllegalArgumentException) { }
        assertEquals(1, servidor.requestCount)
    }

    @Test fun `publicar com enquete recusa duracao e quantidade fora das regras`() = runBlocking {
        try { api().publicarComEnquete("x", listOf("Sim", "Não"), 5); fail() } catch (_: IllegalArgumentException) { }
        try { api().publicarComEnquete("x", listOf("Sim"), 60); fail() } catch (_: IllegalArgumentException) { }
        assertEquals(0, servidor.requestCount)
    }
}

class MencoesTextoTest {
    private fun trechos(t: String) = br.com.jrlemedev.estagram.ui.TrechosMencao.achar(t).map { t.substring(it.first, it.last + 1) }

    @Test fun `acha mencoes validas e ignora e-mail e ponto final`() {
        assertEquals(listOf("@ana.silva", "@jr_1"), trechos("oi @ana.silva e @jr_1."))
        assertEquals(listOf("@ana"), trechos("@ana, tudo bem?"))
        assertEquals(emptyList<String>(), trechos("fale com a@exemplo.com ou @ab ou @@dup"))
        assertEquals(listOf("@bia"), trechos("(@bia)"))
    }
}
