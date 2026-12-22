package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.push.ControladorPush
import br.com.jrlemedev.estagram.push.ProvedorToken
import br.com.jrlemedev.estagram.push.PushPrefs
import br.com.jrlemedev.estagram.push.ValidacaoPush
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
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

class PushTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val post = "22222222-2222-4222-8222-222222222222"
    private val token = "d" + "x".repeat(40) + ":APA91b" + "Y".repeat(60) + "-_"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }


    private class PrefsFalsas(var lig: Boolean = false, var tok: String? = null) : PushPrefs {
        override fun ligado() = lig
        override fun token() = tok
        override fun gravar(ligado: Boolean, token: String?) { lig = ligado; tok = token }
    }
    private class ProvedorFalso(override val disponivel: Boolean = true, var proximo: String? = null) : ProvedorToken {
        var apagou = false
        var auto = false
        override suspend fun obter() = proximo
        override suspend fun apagar() { apagou = true }
        override fun autoInicializar(ligar: Boolean) { auto = ligar }
    }

    @Test fun `ligar pede o token, registra no banco e guarda a escolha`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(204))
        val prefs = PrefsFalsas(); val prov = ProvedorFalso(proximo = token)
        assertTrue(ControladorPush(api(), prefs, prov).ligar())
        assertTrue(prefs.lig && prefs.tok == token && prov.auto)
        assertEquals("/rest/v1/rpc/push_android_registrar", servidor.takeRequest().path)
    }

    @Test fun `ligar sem firebase ou sem token nao registra nada`() = runBlocking {
        val prefs = PrefsFalsas()
        assertFalse(ControladorPush(api(), prefs, ProvedorFalso(disponivel = false)).ligar())
        assertFalse(ControladorPush(api(), prefs, ProvedorFalso(proximo = "curto")).ligar())
        assertFalse(prefs.lig)
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `falha do banco ao ligar deixa desligado`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"code":"P0001","message":"limite_acoes"}"""))
        val prefs = PrefsFalsas(); val prov = ProvedorFalso(proximo = token)
        try { ControladorPush(api(), prefs, prov).ligar(); fail("deveria falhar") } catch (_: ErroApi) { }
        assertFalse(prefs.lig); assertFalse(prov.auto)
    }

    @Test fun `desligar tira o token do servidor e do google`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(204))
        val prefs = PrefsFalsas(true, token); val prov = ProvedorFalso(proximo = token)
        ControladorPush(api(), prefs, prov).desligar()
        assertFalse(prefs.lig); assertNull(prefs.tok); assertTrue(prov.apagou); assertFalse(prov.auto)
        assertEquals("/rest/v1/rpc/push_android_remover", servidor.takeRequest().path)
    }

    @Test fun `sincronizar so registra se a pessoa deixou ligado`() = runBlocking {
        val prov = ProvedorFalso(proximo = token)
        ControladorPush(api(), PrefsFalsas(false, null), prov).sincronizar()
        assertEquals(0, servidor.requestCount)
        servidor.enqueue(MockResponse().setResponseCode(204))
        ControladorPush(api(), PrefsFalsas(true, null), prov).sincronizar()
        assertEquals("/rest/v1/rpc/push_android_registrar", servidor.takeRequest().path)
    }

    @Test fun `token novo do google so vale se ligado e bem formado`() = runBlocking {
        ControladorPush(api(), PrefsFalsas(false, null), ProvedorFalso()).novoToken(token)
        ControladorPush(api(), PrefsFalsas(true, null), ProvedorFalso()).novoToken("curto")
        assertEquals(0, servidor.requestCount)
        servidor.enqueue(MockResponse().setResponseCode(204))
        ControladorPush(api(), PrefsFalsas(true, null), ProvedorFalso()).novoToken(token)
        assertEquals(1, servidor.requestCount)
    }

    @Test fun `aviso valido vira notificacao com so o corpo e o caminho`() {
        val a = ValidacaoPush.aviso(mapOf("t" to "Qualquer coisa", "c" to "Ana curtiu o seu post", "u" to "/post/$post", "g" to "curtida:$post"))
        assertNotNull(a)
        assertEquals("Ana curtiu o seu post", a!!.corpo)
        assertEquals("/post/$post", a.caminho)
    }

    @Test fun `aviso de mensagem so aceita conversa em uuid e vira id da conversa`() {
        val conv = "22222222-2222-4222-8222-222222222222"
        val base = mapOf("c" to "Ana enviou uma mensagem", "u" to "/mensagens/$conv", "g" to "mensagem:$conv")
        val a = ValidacaoPush.aviso(base)
        assertNotNull(a)
        assertEquals(conv, ValidacaoPush.conversa(a!!.caminho))
        assertNull(ValidacaoPush.conversa("/post/$conv"))
        assertNull(ValidacaoPush.conversa("/mensagens/../admin"))
        assertNull(ValidacaoPush.aviso(base + ("u" to "/mensagens/1 or 1=1")))
        assertNull(ValidacaoPush.aviso(base + ("u" to "/mensagens/$conv/x")))
        assertTrue(ValidacaoPush.UUID_CONVERSA.matches(conv)); assertFalse(ValidacaoPush.UUID_CONVERSA.matches("$conv\n"))
    }

    @Test fun `aviso de evento so aceita uuid e vira id do evento`() {
        val ev = "55555555-5555-4555-8555-555555555555"
        val base = mapOf("c" to "Amanhã às 10:00: Casual Day", "u" to "/eventos/$ev", "g" to "evento:$ev")
        val a = ValidacaoPush.aviso(base)
        assertNotNull(a)
        assertEquals(ev, ValidacaoPush.evento(a!!.caminho))
        assertNull(ValidacaoPush.conversa(a.caminho))
        assertNull(ValidacaoPush.evento("/post/$ev"))
        assertNull(ValidacaoPush.evento("/eventos/../admin"))
        assertNull(ValidacaoPush.aviso(base + ("u" to "/eventos/1 or 1=1")))
        assertNull(ValidacaoPush.aviso(base + ("u" to "/eventos/$ev/x")))
    }

    @Test fun `aviso fora do formato e descartado`() {
        val base = mapOf("c" to "Ana curtiu o seu post", "u" to "/post/$post", "g" to "curtida:$post")
        assertNull(ValidacaoPush.aviso(base - "c"))
        assertNull(ValidacaoPush.aviso(base + ("c" to "x".repeat(141))))
        assertNull(ValidacaoPush.aviso(base + ("u" to "https://evil.example/")))
        assertNull(ValidacaoPush.aviso(base + ("u" to "//evil.example")))
        assertNull(ValidacaoPush.aviso(base + ("u" to "/admin/membros")))
        assertNull(ValidacaoPush.aviso(base + ("g" to "qualquer coisa")))
        assertTrue(ValidacaoPush.aviso(base + ("u" to "/u/ana.silva")) != null)
        assertTrue(ValidacaoPush.aviso(base + ("u" to "/instants")) != null)
        assertEquals("Ana x", ValidacaoPush.aviso(base + ("c" to "Ana\u0000x"))!!.corpo)
    }

    @Test fun `token do fcm so passa no formato esperado`() {
        assertTrue(ValidacaoPush.TOKEN.matches(token))
        assertFalse(ValidacaoPush.TOKEN.matches("curto"))
        assertFalse(ValidacaoPush.TOKEN.matches(token + " "))
        assertFalse(ValidacaoPush.TOKEN.matches(token + "/../"))
    }

    @Test fun `registrar manda o token ao banco`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(204))
        api().pushRegistrar(token)
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/push_android_registrar", req.path)
        assertTrue(req.body.readUtf8().contains("\"p_token\":\"$token\""))
    }

    @Test fun `registrar e remover recusam token malformado sem ir a rede`() = runBlocking {
        try { api().pushRegistrar("curto"); fail("deveria recusar") } catch (_: ErroApi) { }
        api().pushRemover("curto") // ignora em silêncio
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `remover chama a funcao de remocao`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(204))
        api().pushRemover(token)
        assertEquals("/rest/v1/rpc/push_android_remover", servidor.takeRequest().path)
    }
}
