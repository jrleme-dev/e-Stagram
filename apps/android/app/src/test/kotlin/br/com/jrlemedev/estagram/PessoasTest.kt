package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.pessoas.ListaPessoasViewModel
import br.com.jrlemedev.estagram.pessoas.OrigemPessoas
import br.com.jrlemedev.estagram.pessoas.PerfilViewModel
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.CursorPessoas
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteFeed
import br.com.jrlemedev.estagram.rede.FontePessoas
import br.com.jrlemedev.estagram.rede.PaginaFeed
import br.com.jrlemedev.estagram.rede.PaginaPessoas
import br.com.jrlemedev.estagram.rede.PerfilCompleto
import br.com.jrlemedev.estagram.rede.PerfilPublico
import br.com.jrlemedev.estagram.rede.PessoaApp
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.rede.TipoLista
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
import org.junit.Before
import org.junit.Test

class PessoasTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val ana = "22222222-2222-4222-8222-222222222222"
    private val beto = "33333333-3333-4333-8333-333333333333"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun ok(corpo: String, faixa: String? = null) =
        servidor.enqueue(MockResponse().setBody(corpo).also { if (faixa != null) it.setHeader("Content-Range", faixa) })

    // --- API ---
    @Test fun `buscar pessoas manda consulta limitada e cursor, e devolve proxima pagina`() = runBlocking {
        ok("""[{"id":"$ana","usuario":"ana","nome":"Ana","nome_ordem":"ana","eu_sigo":true},{"id":"$beto","usuario":"beto","nome":"Beto","nome_ordem":"beto"}]""")
        val p = api().buscarPessoas("  " + "x".repeat(60), CursorPessoas("aaa", null, ana), 1)
        val corpo = servidor.takeRequest().body.readUtf8()
        assertTrue(corpo.contains("\"p_limite\":2") && corpo.contains("p_cursor_nome") && corpo.contains("\"p_q\":\"${"x".repeat(40)}\""))
        assertEquals(1, p.pessoas.size)
        assertEquals(CursorPessoas("ana", null, ana), p.proximo)
        assertTrue(p.pessoas.single().euSigo)
    }

    @Test fun `lista de seguidores usa o tipo da api e cursor por data`() = runBlocking {
        ok("""[{"id":"$ana","usuario":"ana","nome":"Ana","criado_em":"2026-01-01T10:00:00Z","eu_sigo":false,"eh_eu":false}]""")
        val p = api().listarSeguidores(beto, TipoLista.SEGUINDO, null)
        val corpo = servidor.takeRequest().body.readUtf8()
        assertTrue(corpo.contains("\"p_tipo\":\"seguindo\"") && corpo.contains(beto))
        assertNull(p.proximo)
    }

    @Test fun `perfil le dados e conta pelo Content-Range`() = runBlocking {
        ok("""[{"id":"$ana","usuario":"ana","nome":"Ana","bio":"oi","cargo":"Dev"}]""")
        ok("[]", "0-0/12"); ok("[]", "0-0/3"); ok("[]", "0-0/1"); ok("[]", "0-0/1"); ok("[]", "0-0/7")
        val r = api().perfilPorUsuario("ana", eu)!!
        assertEquals(7, r.publicacoes); assertEquals(12, r.seguidores); assertEquals(3, r.seguindo); assertTrue(r.euSigo); assertFalse(r.ehEu); assertTrue(r.meSegue)
        val req = servidor.takeRequest()
        assertTrue(req.path!!.contains("usuario=eq.ana"))
        val contagem = servidor.takeRequest()
        assertEquals("count=exact", contagem.getHeader("Prefer"))
        assertEquals("Bearer ACESSO", contagem.getHeader("Authorization"))
    }

    @Test fun `perfil inexistente devolve nulo e usuario fora do formato nem vai a rede`() = runBlocking {
        ok("[]")
        assertNull(api().perfilPorUsuario("fulano", eu))
        servidor.takeRequest()
        val antes = servidor.requestCount
        assertNull(api().perfilPorUsuario("a=b&select=*", eu))
        assertEquals(antes, servidor.requestCount)
    }

    @Test fun `proprio perfil nao consulta se eu sigo`() = runBlocking {
        ok("""[{"id":"$eu","usuario":"meu.user","nome":"Eu"}]""")
        ok("[]", "0-0/0"); ok("[]", "0-0/0"); ok("[]", "0-0/0")
        val r = api().perfilPorUsuario("meu.user", eu)!!
        assertTrue(r.ehEu); assertEquals(4, servidor.requestCount)
    }

    @Test fun `contagem sem cabecalho e resposta invalida`() = runBlocking {
        ok("""[{"id":"$ana","usuario":"ana","nome":"Ana"}]"""); ok("[]")
        try { api().perfilPorUsuario("ana", eu); throw AssertionError() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `seguir e deixar de seguir chamam as funcoes do banco e validam o id`() = runBlocking {
        ok("null"); ok("null")
        api().seguir(ana); api().deixarDeSeguir(ana)
        assertEquals("/rest/v1/rpc/seguir", servidor.takeRequest().path)
        assertEquals("/rest/v1/rpc/deixar_de_seguir", servidor.takeRequest().path)
        try { api().seguir("x"); throw AssertionError() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    // --- ViewModels ---
    private class FontePessoasFalsa : FontePessoas {
        var pessoas = listOf(PessoaApp(id = "a", usuario = "ana", nome = "Ana"), PessoaApp(id = "b", usuario = "beto", nome = "Beto", euSigo = true))
        var erroSeguir: ErroApi? = null
        var seguiu = mutableListOf<String>()
        var consultas = mutableListOf<String>()
        override suspend fun buscarPessoas(consulta: String, cursor: CursorPessoas?, tamanho: Int): PaginaPessoas { consultas += consulta; return PaginaPessoas(pessoas, null) }
        override suspend fun listarSeguidores(perfilId: String, tipo: TipoLista, cursor: CursorPessoas?, tamanho: Int) = PaginaPessoas(pessoas, null)
        override suspend fun perfilPorUsuario(usuario: String, meuId: String): PerfilCompleto? =
            if (usuario == "ninguem") null else PerfilCompleto(PerfilPublico("a", usuario, "Ana"), 5, 2, false, false)
        override suspend fun seguir(id: String) { erroSeguir?.let { throw it }; seguiu += "+$id" }
        override suspend fun deixarDeSeguir(id: String) { erroSeguir?.let { throw it }; seguiu += "-$id" }
    }

    @Test fun `diretorio carrega, busca com espera e segue com reversao na falha`() {
        val f = FontePessoasFalsa()
        val m = ListaPessoasViewModel(f, OrigemPessoas.Diretorio, {}, espera = {})
        assertEquals(2, m.estado.value.pessoas.size)
        m.mudarConsulta("an")
        assertEquals(listOf("", "an"), f.consultas)
        m.alternarSeguir("a")
        assertTrue(m.estado.value.pessoas.first { it.id == "a" }.euSigo)
        m.alternarSeguir("b")
        assertFalse(m.estado.value.pessoas.first { it.id == "b" }.euSigo)
        assertEquals(listOf("+a", "-b"), f.seguiu)
        f.erroSeguir = ErroApi(ErroApi.Tipo.SERVIDOR, "limite_acoes")
        m.alternarSeguir("a")
        assertTrue(m.estado.value.pessoas.first { it.id == "a" }.euSigo)
        assertEquals("Muitas ações em pouco tempo. Aguarde um minuto.", m.estado.value.aviso)
    }

    @Test fun `nao segue a si mesmo e lista de seguidores ignora busca`() {
        val f = FontePessoasFalsa().apply { pessoas = listOf(PessoaApp(id = "eu", usuario = "eu", nome = "Eu", ehEu = true)) }
        val m = ListaPessoasViewModel(f, OrigemPessoas.Seguidores("x"), {}, espera = {})
        m.alternarSeguir("eu"); m.mudarConsulta("zzz")
        assertTrue(f.seguiu.isEmpty()); assertEquals("", m.estado.value.consulta)
    }

    @Test fun `perfil carrega, ajusta o contador ao seguir e desfaz na falha`() {
        val f = FontePessoasFalsa(); var saiu = 0
        val m = PerfilViewModel(f, "ana", "eu", { saiu++ })
        assertEquals(5, m.estado.value.perfil!!.seguidores)
        m.alternarSeguir()
        assertEquals(6, m.estado.value.perfil!!.seguidores); assertTrue(m.estado.value.perfil!!.euSigo)
        f.erroSeguir = ErroApi(ErroApi.Tipo.SESSAO_EXPIRADA)
        m.alternarSeguir()
        assertEquals(6, m.estado.value.perfil!!.seguidores); assertTrue(m.estado.value.perfil!!.euSigo)
        assertEquals(1, saiu)
    }

    @Test fun `perfil inexistente mostra nao encontrado`() {
        val m = PerfilViewModel(FontePessoasFalsa(), "ninguem", "eu", {})
        assertTrue(m.estado.value.naoEncontrado); assertNull(m.estado.value.perfil)
    }

    // --- Posts de um perfil dentro do FeedViewModel ---
    private fun post(id: String, autor: String = "a") = PostFeed(id = id, texto = "t$id", criadoEm = "2026-01-0${id}T10:00:00Z", autorId = autor, autorUsuario = "ana", autorNome = "Ana")

    private class FonteComAutor(val porAutor: Map<String, List<PostFeed>>) : FonteFeed {
        override suspend fun feed(aba: AbaFeed, cursor: CursorFeed?, tamanho: Int) = PaginaFeed(emptyList(), null)
        override suspend fun feedDoAutor(autorId: String, cursor: CursorFeed?, tamanho: Int) = PaginaFeed(porAutor[autorId].orEmpty(), null)
    }

    @Test fun `abrir autor carrega os posts dele e trocar de autor limpa a lista anterior`() {
        val f = FeedViewModel(FonteComAutor(mapOf("a" to listOf(post("1")), "b" to listOf(post("2", "b")))), {}, io = Dispatchers.Main)
        f.abrirAutor("a")
        assertEquals(listOf("1"), f.estado.value.autor.posts.map { it.id })
        f.abrirAutor("b")
        assertEquals(listOf("2"), f.estado.value.autor.posts.map { it.id })
        f.fecharAutor()
        assertNull(f.estado.value.autorId); assertTrue(f.estado.value.autor.posts.isEmpty())
    }

    @Test fun `curtir e excluir valem tambem para posts do perfil`() {
        val acoes = object : br.com.jrlemedev.estagram.rede.FontePosts {
            override suspend fun curtir(postId: String) = 4
            override suspend fun descurtir(postId: String) = 3
            override suspend fun comentarios(postId: String, cursor: CursorFeed?, tamanho: Int) = throw UnsupportedOperationException()
            override suspend fun comentar(id: String, postId: String, texto: String) {}
            override suspend fun removerComentario(id: String) {}
            override suspend fun editarPost(id: String, texto: String) {}
            override suspend fun removerPost(id: String) {}
            override suspend fun denunciar(tipo: String, alvo: String, motivo: br.com.jrlemedev.estagram.rede.MotivoDenuncia, detalhe: String?) {}
        }
        val f = FeedViewModel(FonteComAutor(mapOf("a" to listOf(post("1")))), {}, io = Dispatchers.Main, acoes = acoes)
        f.abrirAutor("a")
        f.alternarCurtida("1")
        assertTrue(f.estado.value.autor.posts.single().euCurti); assertEquals(4, f.estado.value.autor.posts.single().curtidas)
        f.excluirPost("1") {}
        assertTrue(f.estado.value.autor.posts.isEmpty())
        assertNotNull(f.estado.value.aviso)
    }
}
