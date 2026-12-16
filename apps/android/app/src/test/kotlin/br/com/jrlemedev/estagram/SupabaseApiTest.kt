package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.ResultadoEntrada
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
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

class SupabaseApiTest {
    private lateinit var servidor: MockWebServer
    private lateinit var armazem: ArmazemEmMemoria
    private var agora = 1_000_000L

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; armazem = ArmazemEmMemoria() }
    @After fun fechar() { servidor.shutdown() }

    private fun api(armazemUsado: ArmazemEmMemoria = armazem) = SupabaseApi(
        baseUrl = servidor.url("/").toString(), chavePublicavel = "chave-publicavel-teste", http = OkHttpClient(),
        armazem = armazemUsado, agoraS = { agora }, permitirHttpEmTeste = true,
    )

    private fun token(acesso: String = "ACESSO", renovacao: String = "RENOVA", fatores: String = "[]") =
        """{"access_token":"$acesso","refresh_token":"$renovacao","expires_in":3600,"user":{"id":"u-1","factors":$fatores}}"""

    private fun json(corpo: String, codigo: Int = 200) = MockResponse().setResponseCode(codigo).setBody(corpo)

    @Test fun `exige https fora de teste`() {
        try {
            SupabaseApi("http://exemplo.com", "k", OkHttpClient(), ArmazemEmMemoria())
            fail("deveria recusar http")
        } catch (_: IllegalArgumentException) { }
    }

    @Test fun `entrar sem 2FA devolve sessao e envia so a chave publicavel`() = runBlocking {
        servidor.enqueue(json(token()))
        val r = api().entrar("a@b.co", "senha-segura")
        assertTrue(r is ResultadoEntrada.Pronto)
        val req = servidor.takeRequest()
        assertEquals("/auth/v1/token?grant_type=password", req.path)
        assertEquals("chave-publicavel-teste", req.getHeader("apikey"))
        assertNull(req.getHeader("Authorization"))
        assertEquals(1_003_600L, (r as ResultadoEntrada.Pronto).sessao.expiraEmS)
    }

    @Test fun `entrar com fator verificado pede MFA e nao grava sessao parcial`() = runBlocking {
        servidor.enqueue(json(token(fatores = """[{"id":"11111111-1111-1111-1111-111111111111","factor_type":"totp","status":"verified"}]""")))
        val a = api()
        val r = a.entrar("a@b.co", "x")
        assertTrue(r is ResultadoEntrada.PrecisaMfa)
        assertNull(armazem.ler())
        assertNull(a.sessaoAtual)
    }

    @Test fun `fator nao verificado nao conta como 2FA`() = runBlocking {
        servidor.enqueue(json(token(fatores = """[{"id":"11111111-1111-1111-1111-111111111111","factor_type":"totp","status":"unverified"}]""")))
        assertTrue(api().entrar("a@b.co", "x") is ResultadoEntrada.Pronto)
    }

    @Test fun `credenciais erradas viram erro generico sem texto do servidor`() = runBlocking {
        servidor.enqueue(json("""{"msg":"Invalid login credentials para a@b.co"}""", 400))
        try { api().entrar("a@b.co", "x"); fail() } catch (e: ErroApi) {
            assertEquals(ErroApi.Tipo.CREDENCIAIS, e.tipo)
            assertFalse(e.message!!.contains("a@b.co"))
        }
    }

    @Test fun `limite de tentativas vira LIMITE`() = runBlocking {
        servidor.enqueue(json("{}", 429))
        try { api().entrar("a@b.co", "x"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.LIMITE, e.tipo) }
    }

    @Test fun `MFA faz desafio e verificacao e devolve token novo`() = runBlocking {
        val fator = "11111111-1111-1111-1111-111111111111"
        servidor.enqueue(json("""{"id":"desafio-1"}"""))
        servidor.enqueue(json(token(acesso = "AAL2", renovacao = "R2").replace(""","user":{"id":"u-1","factors":[]}""", "")))
        val parcial = Sessao("PARCIAL", "RP", agora + 3600, "u-1")
        val nova = api().verificarMfa(fator, "123456", parcial)
        assertEquals("AAL2", nova.acesso)
        assertEquals("u-1", nova.usuarioId)
        val desafio = servidor.takeRequest()
        assertEquals("/auth/v1/factors/$fator/challenge", desafio.path)
        assertEquals("Bearer PARCIAL", desafio.getHeader("Authorization"))
        val verificar = servidor.takeRequest()
        assertTrue(verificar.body.readUtf8().contains(""""code":"123456""""))
    }

    @Test fun `MFA recusa fator que nao e uuid`() = runBlocking {
        try { api().verificarMfa("../../admin", "123456", Sessao("a", "b", 0, "u")); fail() } catch (_: IllegalArgumentException) { }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `codigo errado vira CODIGO_INVALIDO`() = runBlocking {
        servidor.enqueue(json("""{"id":"d"}"""))
        servidor.enqueue(json("{}", 400))
        try { api().verificarMfa("11111111-1111-1111-1111-111111111111", "000000", Sessao("a", "b", 0, "u")); fail() }
        catch (e: ErroApi) { assertEquals(ErroApi.Tipo.CODIGO_INVALIDO, e.tipo) }
    }

    private fun feedJson(n: Int) = (1..n).joinToString(",", "[", "]") {
        """{"id":"p$it","texto":"post $it","criado_em":"2026-12-15T10:0$it:00+00:00","autor_id":"u","autor_usuario":"ana","autor_nome":"Ana","imagens":[],"campo_novo":1}"""
    }

    @Test fun `feed pagina com uma linha a mais e devolve cursor`() = runBlocking {
        armazem.gravar(Sessao("ACESSO", "R", agora + 3600, "u-1"))
        servidor.enqueue(json(feedJson(4)))
        val p = api().feed(AbaFeed.GERAL, null, tamanho = 3)
        assertEquals(3, p.posts.size)
        assertEquals(CursorFeed("2026-12-15T10:03:00+00:00", "p3"), p.proximo)
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/feed_posts", req.path)
        assertEquals("Bearer ACESSO", req.getHeader("Authorization"))
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains(""""p_aba":"geral"""") && corpo.contains(""""p_limite":4"""))
    }

    @Test fun `ultima pagina nao tem cursor`() = runBlocking {
        armazem.gravar(Sessao("ACESSO", "R", agora + 3600, "u-1"))
        servidor.enqueue(json(feedJson(2)))
        assertNull(api().feed(AbaFeed.SEGUINDO, null, tamanho = 3).proximo)
    }

    @Test fun `token perto de expirar e renovado antes da chamada`() = runBlocking {
        armazem.gravar(Sessao("VELHO", "R-VELHA", agora + 10, "u-1"))
        servidor.enqueue(json(token(acesso = "NOVO", renovacao = "R-NOVA")))
        servidor.enqueue(json("[]"))
        api().feed(AbaFeed.GERAL, null)
        assertEquals("/auth/v1/token?grant_type=refresh_token", servidor.takeRequest().path)
        assertEquals("Bearer NOVO", servidor.takeRequest().getHeader("Authorization"))
        assertEquals("R-NOVA", armazem.ler()!!.renovacao)
    }

    @Test fun `401 renova uma vez e repete`() = runBlocking {
        armazem.gravar(Sessao("A1", "R1", agora + 3600, "u-1"))
        servidor.enqueue(json("{}", 401))
        servidor.enqueue(json(token(acesso = "A2", renovacao = "R2")))
        servidor.enqueue(json("[]"))
        api().feed(AbaFeed.GERAL, null)
        assertEquals(3, servidor.requestCount)
    }

    @Test fun `renovacao recusada limpa a sessao`() = runBlocking {
        armazem.gravar(Sessao("A1", "R1", agora + 3600, "u-1"))
        servidor.enqueue(json("{}", 401))
        servidor.enqueue(json("""{"error":"invalid_grant"}""", 400))
        val a = api()
        try { a.feed(AbaFeed.GERAL, null); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.SESSAO_EXPIRADA, e.tipo) }
        assertNull(armazem.ler())
        assertNull(a.sessaoAtual)
    }

    @Test fun `sem rede mantem a sessao`() = runBlocking {
        armazem.gravar(Sessao("A1", "R1", agora + 3600, "u-1"))
        val a = api()
        servidor.shutdown()
        try { a.feed(AbaFeed.GERAL, null); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.SEM_REDE, e.tipo) }
        assertNotNull(armazem.ler())
    }

    @Test fun `sair limpa o aparelho mesmo se o servidor falhar`() = runBlocking {
        armazem.gravar(Sessao("A1", "R1", agora + 3600, "u-1"))
        servidor.enqueue(json("{}", 500))
        val a = api()
        a.sair()
        assertNull(armazem.ler())
        assertNull(a.sessaoAtual)
        assertEquals("/auth/v1/logout?scope=local", servidor.takeRequest().path)
    }

    @Test fun `resposta enorme e recusada`() = runBlocking {
        armazem.gravar(Sessao("A1", "R1", agora + 3600, "u-1"))
        servidor.enqueue(json("[" + "\"x\",".repeat(1_100_000) + "\"x\"]"))
        try { api().feed(AbaFeed.GERAL, null); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `resposta fora do formato vira RESPOSTA_INVALIDA`() = runBlocking {
        armazem.gravar(Sessao("A1", "R1", agora + 3600, "u-1"))
        servidor.enqueue(json("""{"nao":"lista"}"""))
        try { api().feed(AbaFeed.GERAL, null); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `toString da sessao nao mostra tokens`() {
        val s = Sessao("SEGREDO-ACESSO", "SEGREDO-RENOVA", 1, "u-1")
        assertFalse(s.toString().contains("SEGREDO"))
    }
}
