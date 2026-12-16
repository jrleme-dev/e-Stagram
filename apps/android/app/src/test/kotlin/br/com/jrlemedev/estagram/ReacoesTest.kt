package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.rede.ContagemReacao
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.Reacao
import br.com.jrlemedev.estagram.rede.ResumoReacoes
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Sessao
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

class ReacoesTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val post = "22222222-2222-4222-8222-222222222222"
    private val c1 = "33333333-3333-4333-8333-333333333333"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }

    @Test fun `trocar a reacao tira a antiga, poe a nova e ordena pelas mais usadas`() {
        val r = ResumoReacoes(listOf(ContagemReacao("coracao", 3), ContagemReacao("riso", 1)), minha = "riso")
        val t = r.trocar("fogo")
        assertEquals("fogo", t.minha)
        assertEquals(listOf("coracao", "fogo"), t.contagens.map { it.codigo })
        assertEquals(4, t.total)
        val tirou = t.trocar(null)
        assertNull(tirou.minha)
        assertEquals(3, tirou.total)
    }

    @Test fun `post antigo sem detalhamento mostra as curtidas como coracoes`() {
        val p = PostFeed("1", "t", "2026-01-01T00:00:00Z", autorId = "a", autorUsuario = "u", autorNome = "n", curtidas = 4, euCurti = true)
        assertEquals(listOf(ContagemReacao("coracao", 4)), p.resumo.contagens)
        assertEquals("coracao", p.resumo.minha)
    }

    @Test fun `reagir manda codigo da lista fixa e devolve o total`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("5"))
        assertEquals(5, api().reagir(post, Reacao.FOGO))
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/reagir_post", req.path)
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains("\"p_reacao\":\"fogo\"") && corpo.contains("\"p_post\":\"$post\""))
    }

    @Test fun `reagir em comentario e remover usam as funcoes certas e validam o id`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("null")); servidor.enqueue(MockResponse().setBody("null"))
        api().reagirComentario(c1, Reacao.RISO)
        assertEquals("/rest/v1/rpc/reagir_comentario", servidor.takeRequest().path)
        api().removerReacaoComentario(c1)
        assertEquals("/rest/v1/rpc/remover_reacao_comentario", servidor.takeRequest().path)
        try { api().reagirComentario("../x", Reacao.RISO); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
        assertEquals(2, servidor.requestCount)
    }

    @Test fun `reacoes de posts agrupa por alvo, descarta codigo desconhecido e ids invalidos`() = runBlocking {
        servidor.enqueue(MockResponse().setBody(
            """[{"alvo_id":"$post","reacao":"riso","qtd":1,"minha":false},{"alvo_id":"$post","reacao":"fogo","qtd":3,"minha":true},
               {"alvo_id":"$post","reacao":"hack","qtd":9,"minha":false}]""",
        ))
        val mapa = api().reacoesDePosts(listOf(post, "invalido"))
        val r = mapa.getValue(post)
        assertEquals(listOf("fogo", "riso"), r.contagens.map { it.codigo })
        assertEquals("fogo", r.minha)
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/reacoes_de_posts", req.path)
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains(post) && !corpo.contains("invalido"))
        assertTrue(api().reacoesDePosts(listOf("invalido")).isEmpty())
        assertEquals(1, servidor.requestCount)
    }
}
