package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Sessao
import br.com.jrlemedev.estagram.sessao.Validacao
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

class InteracoesPostTest {
    private lateinit var servidor: MockWebServer
    private val agora = 1_000_000L
    private val id = "11111111-1111-4111-8111-111111111111"
    private val outro = "22222222-2222-4222-8222-222222222222"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", agora + 3600, "u-1")) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { agora }, permitirHttpEmTeste = true)
    }

    private fun resp(corpo: String, codigo: Int = 200) = servidor.enqueue(MockResponse().setResponseCode(codigo).setBody(corpo))

    @Test fun `curtir chama a funcao do banco e devolve a contagem`() = runBlocking {
        resp("7")
        assertEquals(7, api().curtir(id))
        val r = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/curtir", r.path)
        assertEquals("Bearer ACESSO", r.getHeader("Authorization"))
        assertTrue(r.body.readUtf8().contains(id))
    }

    @Test fun `descurtir usa a funcao propria`() = runBlocking {
        resp("0")
        assertEquals(0, api().descurtir(id))
        assertEquals("/rest/v1/rpc/descurtir", servidor.takeRequest().path)
    }

    @Test fun `id que nao e uuid nunca chega ao servidor`() = runBlocking {
        try { api().curtir("../x"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `contagem invalida e recusada`() = runBlocking {
        resp("-3")
        try { api().curtir(id); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `comentar envia id do cliente, post e texto`() = runBlocking {
        resp("null")
        api().comentar(outro, id, "olá")
        val r = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/comentar", r.path)
        val corpo = r.body.readUtf8()
        assertTrue(corpo.contains("p_id") && corpo.contains(outro) && corpo.contains("p_post_id") && corpo.contains("olá"))
    }

    @Test fun `codigo do banco na lista vira ErroApi com codigo`() = runBlocking {
        resp("""{"code":"P0001","message":"limite_comentarios"}""", 400)
        try { api().comentar(outro, id, "x"); fail() } catch (e: ErroApi) { assertEquals("limite_comentarios", e.codigo) }
    }

    @Test fun `texto de erro desconhecido nao vaza para a tela`() = runBlocking {
        resp("""{"code":"P0001","message":"relation \"x\" does not exist at db-internal-host"}""", 400)
        try { api().removerPost(id); fail() } catch (e: ErroApi) { assertNull(e.codigo) }
    }

    @Test fun `denunciar so aceita post ou comentario e manda o motivo da api`() = runBlocking {
        resp("null")
        api().denunciar("post", id, MotivoDenuncia.DADOS, "  ")
        val corpo = servidor.takeRequest().body.readUtf8()
        assertTrue(corpo.contains("dados_pessoais"))
        assertFalse(corpo.contains("p_detalhe"))
        try { api().denunciar("usuario", id, MotivoDenuncia.SPAM, null); fail() } catch (_: IllegalArgumentException) { }
    }

    @Test fun `listar comentarios devolve proxima pagina quando sobra item`() = runBlocking {
        val linha = { n: Int -> """{"id":"3333333$n-3333-4333-8333-333333333333","texto":"t$n","criado_em":"2026-01-0${n}T10:00:00Z","autor_id":"$id","autor_usuario":"ana","autor_nome":"Ana","eh_meu":false}""" }
        resp("[${linha(1)},${linha(2)},${linha(3)}]")
        val p = api().comentarios(id, null, 2)
        assertEquals(2, p.comentarios.size)
        assertEquals(p.comentarios.last().id, p.proximo?.id)
    }

    @Test fun `validacao de comentario e post`() {
        assertFalse(Validacao.textoComentario("   "))
        assertTrue(Validacao.textoComentario("a".repeat(500)))
        assertFalse(Validacao.textoComentario("a".repeat(501)))
        assertFalse(Validacao.textoComentario("oi\u0000"))
        assertTrue(Validacao.textoComentario("linha 1\nlinha 2"))
        assertTrue(Validacao.textoPost("😀".repeat(280)))
        assertFalse(Validacao.textoPost("😀".repeat(281)))
        assertFalse(Validacao.textoPost("a\u0007b"))
    }
}
