package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.cache.CacheEmMemoria
import br.com.jrlemedev.estagram.cache.CacheLocal
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteFeed
import br.com.jrlemedev.estagram.rede.PaginaFeed
import br.com.jrlemedev.estagram.rede.PerfilApp
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.EstadoSessao
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.PreferenciasAcessoEmMemoria
import br.com.jrlemedev.estagram.sessao.Sessao
import br.com.jrlemedev.estagram.sessao.SessaoViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class OfflineEAcessoTest {
    private lateinit var servidor: MockWebServer
    private val agora = 1_000_000_000L // ms
    private val perfil = PerfilApp("u-1", "ana", "Ana", "membro", "ativo")

    @Before fun abrir() {
        servidor = MockWebServer().also { it.start() }
        Dispatchers.setMain(UnconfinedTestDispatcher())
    }

    @After fun fechar() {
        servidor.shutdown()
        Dispatchers.resetMain()
    }

    private fun api(armazem: ArmazemEmMemoria = ArmazemEmMemoria()) = SupabaseApi(
        baseUrl = servidor.url("/").toString(), chavePublicavel = "chave", http = OkHttpClient(),
        armazem = armazem, agoraS = { agora / 1000 }, permitirHttpEmTeste = true,
    )

    private fun apiLogada(): SupabaseApi {
        val a = ArmazemEmMemoria()
        a.gravar(Sessao("ACESSO", "RENOVA", agora / 1000 + 3600, "u-1"))
        return api(a)
    }

    private fun <T> aguardar(bloco: suspend () -> T): T = runBlocking { withTimeout(5_000) { bloco() } }

    private fun post(id: String) = PostFeed(
        id = id, texto = "texto $id", criadoEm = "2026-12-16T10:00:00Z", autorId = "u-2", autorUsuario = "bia", autorNome = "Bia",
    )

    // --- API: recuperar senha ---

    @Test fun `recuperar senha envia so o e-mail e a chave publicavel`() = aguardar {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}"))
        api().recuperarSenha("a@b.co")
        val req = servidor.takeRequest()
        assertEquals("POST", req.method)
        assertEquals("/auth/v1/recover", req.path)
        assertEquals("chave", req.getHeader("apikey"))
        assertNull(req.getHeader("Authorization"))
        assertEquals("""{"email":"a@b.co"}""", req.body.readUtf8())
    }

    @Test fun `recuperar senha com limite do servidor vira LIMITE`() = aguardar {
        servidor.enqueue(MockResponse().setResponseCode(429).setBody("{}"))
        try { api().recuperarSenha("a@b.co"); throw AssertionError("deveria falhar") }
        catch (e: ErroApi) { assertEquals(ErroApi.Tipo.LIMITE, e.tipo) }
    }

    // --- Sessão: esqueceu a senha ---

    private fun esperar(vm: SessaoViewModel, cond: (EstadoSessao) -> Boolean) = aguardar { vm.estado.first(cond) }

    @Test fun `esqueceu a senha com e-mail invalido nao chama o servidor`() {
        val vm = SessaoViewModel(api())
        vm.abrirRecuperacao()
        vm.pedirRecuperacao("isso nao e email")
        val e = vm.estado.value as EstadoSessao.RecuperarSenha
        assertEquals(Mensagens.EMAIL_INVALIDO, e.erro)
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `esqueceu a senha aceito mostra mensagem neutra`() {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}"))
        val vm = SessaoViewModel(api())
        vm.pedirRecuperacao("  Ana@Exemplo.com ")
        val e = esperar(vm) { it is EstadoSessao.RecuperarSenha && it.enviado } as EstadoSessao.RecuperarSenha
        assertEquals("ana@exemplo.com", e.email)
        assertTrue(Mensagens.RECUPERACAO_ENVIADA.startsWith("Se existir uma conta"))
    }

    @Test fun `falha do servidor nao revela se a conta existe`() {
        servidor.enqueue(MockResponse().setResponseCode(500).setBody("""{"msg":"Error sending recovery email"}"""))
        val vm = SessaoViewModel(api())
        vm.pedirRecuperacao("ana@exemplo.com")
        val e = esperar(vm) { it is EstadoSessao.RecuperarSenha && !it.ocupado } as EstadoSessao.RecuperarSenha
        assertTrue(e.enviado)
        assertNull(e.erro)
    }

    @Test fun `limite do servidor aparece como erro`() {
        servidor.enqueue(MockResponse().setResponseCode(429).setBody("{}"))
        val vm = SessaoViewModel(api())
        vm.pedirRecuperacao("ana@exemplo.com")
        val limite = esperar(vm) { it is EstadoSessao.RecuperarSenha && !it.ocupado } as EstadoSessao.RecuperarSenha
        assertEquals(Mensagens.LIMITE, limite.erro)
        assertFalse(limite.enviado)
    }

    @Test fun `falta de rede ao pedir recuperacao aparece como erro`() {
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        val vm = SessaoViewModel(api())
        vm.pedirRecuperacao("ana@exemplo.com")
        val semRede = esperar(vm) { it is EstadoSessao.RecuperarSenha && !it.ocupado && it.erro == Mensagens.SEM_REDE } as EstadoSessao.RecuperarSenha
        assertFalse(semRede.enviado)
    }

    // --- Sessão: lembrar ---

    private fun respostaToken() = MockResponse().setResponseCode(200)
        .setBody("""{"access_token":"A","refresh_token":"R","expires_in":3600,"user":{"id":"u-1","factors":[]}}""")

    private fun respostaPerfil() = MockResponse().setResponseCode(200)
        .setBody("""[{"id":"u-1","usuario":"ana","nome":"Ana","papel":"membro","status":"ativo"}]""")

    @Test fun `lembrar marcado guarda so o e-mail depois de a senha ser aceita`() {
        servidor.enqueue(respostaToken()); servidor.enqueue(respostaPerfil())
        val prefs = PreferenciasAcessoEmMemoria()
        val vm = SessaoViewModel(api(), prefs)
        vm.entrar(" Ana@Exemplo.com", "senha-segura", lembrar = true)
        esperar(vm) { it is EstadoSessao.Logado }
        assertEquals("ana@exemplo.com", prefs.emailLembrado())
        assertTrue(prefs.lembrarAtivo())
    }

    @Test fun `lembrar desmarcado apaga o e-mail salvo`() {
        servidor.enqueue(respostaToken()); servidor.enqueue(respostaPerfil())
        val prefs = PreferenciasAcessoEmMemoria().also { it.lembrar("antigo@exemplo.com") }
        val vm = SessaoViewModel(api(), prefs)
        vm.entrar("ana@exemplo.com", "senha-segura", lembrar = false)
        esperar(vm) { it is EstadoSessao.Logado }
        assertNull(prefs.emailLembrado())
        assertFalse(prefs.lembrarAtivo())
    }

    @Test fun `senha errada nao grava o e-mail`() {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("{}"))
        val prefs = PreferenciasAcessoEmMemoria()
        val vm = SessaoViewModel(api(), prefs)
        vm.entrar("ana@exemplo.com", "errada", lembrar = true)
        esperar(vm) { it is EstadoSessao.Deslogado && !it.ocupado && it.erro == Mensagens.CREDENCIAIS }
        assertNull(prefs.emailLembrado())
    }

    // --- Sessão: abrir sem internet ---

    @Test fun `sem internet abre com o perfil salvo`() {
        val cache = CacheEmMemoria().also { it.gravarPerfil("u-1", perfil, agora - 1000) }
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        val vm = SessaoViewModel(apiLogada(), cache = cache, agoraMs = { agora })
        val e = esperar(vm) { it is EstadoSessao.Logado || it is EstadoSessao.SemConexao }
        assertEquals(EstadoSessao.Logado(perfil), e)
    }

    @Test fun `sem internet e sem perfil salvo mostra Sem conexao`() {
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        val vm = SessaoViewModel(apiLogada(), cache = CacheEmMemoria(), agoraMs = { agora })
        assertTrue(esperar(vm) { it is EstadoSessao.Logado || it is EstadoSessao.SemConexao } is EstadoSessao.SemConexao)
    }

    @Test fun `perfil salvo de outra conta ou antigo demais nao vale`() {
        val cache = CacheEmMemoria()
        cache.gravarPerfil("u-9", perfil.copy(id = "u-9"), agora)
        cache.gravarPerfil("u-1", perfil, agora - CacheLocal.VALIDADE_MS - 1)
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        val vm = SessaoViewModel(apiLogada(), cache = cache, agoraMs = { agora })
        assertTrue(esperar(vm) { it is EstadoSessao.Logado || it is EstadoSessao.SemConexao } is EstadoSessao.SemConexao)
    }

    @Test fun `administrador sem sessao aal2 nao abre offline`() {
        val cache = CacheEmMemoria().also { it.gravarPerfil("u-1", perfil.copy(papel = "admin"), agora) }
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        val vm = SessaoViewModel(apiLogada(), cache = cache, agoraMs = { agora }) // token "ACESSO" não é JWT aal2
        assertTrue(esperar(vm) { it is EstadoSessao.Logado || it is EstadoSessao.SemConexao } is EstadoSessao.SemConexao)
    }

    @Test fun `sair apaga a copia local`() {
        val cache = CacheEmMemoria()
        cache.gravarPerfil("u-1", perfil, agora)
        cache.gravarFeed("u-1", AbaFeed.GERAL, listOf(post("p1")), agora)
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START)) // início
        servidor.enqueue(MockResponse().setResponseCode(204)) // logout
        val vm = SessaoViewModel(apiLogada(), cache = cache, agoraMs = { agora })
        esperar(vm) { it is EstadoSessao.Logado }
        vm.sair()
        esperar(vm) { it is EstadoSessao.Deslogado }
        assertNull(cache.lerPerfil("u-1", agora))
        assertNull(cache.lerFeed("u-1", AbaFeed.GERAL, agora))
    }

    // --- Feed: cópia local e sincronização ---

    private class FonteFalsa(var resposta: () -> PaginaFeed) : FonteFeed {
        var chamadas = 0
        override suspend fun feed(aba: AbaFeed, cursor: CursorFeed?, tamanho: Int): PaginaFeed { chamadas++; return resposta() }
    }

    private fun semRede(): Nothing = throw ErroApi(ErroApi.Tipo.SEM_REDE)

    @Test fun `feed grava a primeira pagina na copia local`() {
        val cache = CacheEmMemoria()
        val fonte = FonteFalsa { PaginaFeed(listOf(post("a"), post("b")), CursorFeed("x", "b")) }
        FeedViewModel(fonte, {}, "u-1", cache, agoraMs = { agora }, io = Dispatchers.Main)
        assertEquals(listOf("a", "b"), cache.lerFeed("u-1", AbaFeed.SEGUINDO, agora)!!.posts.map { it.id })
    }

    @Test fun `sem rede mostra a copia com aviso e sem proxima pagina`() {
        val cache = CacheEmMemoria().also { it.gravarFeed("u-1", AbaFeed.SEGUINDO, listOf(post("a")), agora - 5000) }
        val vm = FeedViewModel(FonteFalsa { semRede() }, {}, "u-1", cache, agoraMs = { agora }, io = Dispatchers.Main)
        val a = vm.estado.value.atual
        assertEquals(listOf("a"), a.posts.map { it.id })
        assertTrue(a.offline)
        assertEquals(agora - 5000, a.salvoEmMs)
        assertNull(a.proximo)
        assertNull(a.erro)
        assertFalse(a.carregando)
    }

    @Test fun `sem rede e sem copia mostra o erro de conexao`() {
        val vm = FeedViewModel(FonteFalsa { semRede() }, {}, "u-1", CacheEmMemoria(), agoraMs = { agora }, io = Dispatchers.Main)
        val a = vm.estado.value.atual
        assertTrue(a.posts.isEmpty())
        assertFalse(a.offline)
        assertEquals(Mensagens.SEM_REDE, a.erro)
    }

    @Test fun `copia de outra conta nunca aparece`() {
        val cache = CacheEmMemoria().also { it.gravarFeed("u-9", AbaFeed.SEGUINDO, listOf(post("secreto")), agora) }
        val vm = FeedViewModel(FonteFalsa { semRede() }, {}, "u-1", cache, agoraMs = { agora }, io = Dispatchers.Main)
        assertTrue(vm.estado.value.atual.posts.isEmpty())
    }

    @Test fun `quando a internet volta o feed atualiza sozinho e troca a copia`() {
        val cache = CacheEmMemoria().also { it.gravarFeed("u-1", AbaFeed.SEGUINDO, listOf(post("velho")), agora - 5000) }
        var online = false
        val fonte = FonteFalsa { if (online) PaginaFeed(listOf(post("novo")), null) else semRede() }
        val rede = MutableSharedFlow<Boolean>(replay = 1)
        rede.tryEmit(false)
        val vm = FeedViewModel(fonte, {}, "u-1", cache, rede, { agora }, Dispatchers.Main)
        assertTrue(vm.estado.value.atual.offline)
        online = true
        rede.tryEmit(true)
        val a = vm.estado.value.atual
        assertEquals(listOf("novo"), a.posts.map { it.id })
        assertFalse(a.offline)
        // post apagado no servidor some também da cópia local
        assertEquals(listOf("novo"), cache.lerFeed("u-1", AbaFeed.SEGUINDO, agora)!!.posts.map { it.id })
    }

    @Test fun `sessao expirada ou conta sem permissao encerra a sessao`() {
        for (tipo in listOf(ErroApi.Tipo.SESSAO_EXPIRADA, ErroApi.Tipo.SEM_PERMISSAO)) {
            var saiu = 0
            FeedViewModel(FonteFalsa { throw ErroApi(tipo) }, { saiu++ }, "u-1", CacheEmMemoria(), agoraMs = { agora }, io = Dispatchers.Main)
            assertEquals(tipo.name, 1, saiu)
        }
    }

    @Test fun `cache em memoria respeita a validade`() {
        val c = CacheEmMemoria()
        c.gravarFeed("u-1", AbaFeed.GERAL, listOf(post("a")), 0)
        assertNotNull(c.lerFeed("u-1", AbaFeed.GERAL, CacheLocal.VALIDADE_MS))
        assertNull(c.lerFeed("u-1", AbaFeed.GERAL, CacheLocal.VALIDADE_MS + 1))
    }
}
