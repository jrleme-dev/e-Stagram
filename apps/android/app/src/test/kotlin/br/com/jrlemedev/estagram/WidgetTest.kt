package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.cache.CacheEmMemoria
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.AvisoAgendaNoFeed
import br.com.jrlemedev.estagram.rede.CartaoAniversarioNoFeed
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.EventoNoFeed
import br.com.jrlemedev.estagram.rede.FonteFeed
import br.com.jrlemedev.estagram.rede.ImagemFeed
import br.com.jrlemedev.estagram.rede.PaginaFeed
import br.com.jrlemedev.estagram.rede.PerfilApp
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.EstadoSessao
import br.com.jrlemedev.estagram.sessao.Sessao
import br.com.jrlemedev.estagram.sessao.SessaoViewModel
import br.com.jrlemedev.estagram.widget.AgendaWidget
import br.com.jrlemedev.estagram.widget.ArmazemWidgetEmMemoria
import br.com.jrlemedev.estagram.widget.ArmazemWidgetSp
import br.com.jrlemedev.estagram.widget.ConfigWidget
import br.com.jrlemedev.estagram.widget.ControladorWidget
import br.com.jrlemedev.estagram.widget.ControladorWidget.Resultado
import br.com.jrlemedev.estagram.widget.DestinoWidget
import br.com.jrlemedev.estagram.widget.EstadoWidget
import br.com.jrlemedev.estagram.widget.ItemWidget
import br.com.jrlemedev.estagram.widget.LogicaWidget
import br.com.jrlemedev.estagram.widget.TipoItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.time.Instant
import java.time.ZoneOffset
import java.util.Base64

@OptIn(ExperimentalCoroutinesApi::class)
class WidgetTest {
    private val inicio = Instant.parse("2026-12-30T12:00:00Z")
    private var agora = inicio.toEpochMilli()
    private lateinit var servidor: MockWebServer
    private val cache = CacheEmMemoria()
    private val armazem = ArmazemWidgetEmMemoria()
    private val agenda = AgendaFalsa()
    private var naTela = setOf(1)
    private var redesenhos = 0
    private var manutencao = false
    private val sessoes = ArmazemEmMemoria()

    private var perfil = resposta("""[{"id":"u-1","usuario":"ana","nome":"Ana","papel":"membro","status":"ativo"}]""")
    private var feed: (String) -> MockResponse = { resposta("[${postJson(P1, "Olá, pessoal")}]") }
    private var enquetes = resposta("[]")
    private var token = resposta("{}", 400)
    private val pedidos = ArrayList<String>()

    private class AgendaFalsa : AgendaWidget {
        var ligada = false; val agora = ArrayList<Boolean>(); var vence: Long? = null
        override fun ligar() { ligada = true }
        override fun desligar() { ligada = false }
        override fun atualizarAgora(manual: Boolean) { agora += manual }
        override fun vencerEm(atrasoMs: Long) { vence = atrasoMs }
    }

    @Before fun abrir() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        servidor = MockWebServer()
        servidor.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val c = request.path!!
                synchronized(pedidos) { pedidos += c.substringBefore('?') }
                return when {
                    "rest/v1/perfil" in c -> perfil
                    "feed_posts" in c -> feed(request.body.readUtf8())
                    "enquetes_dos_posts" in c -> enquetes
                    "auth/v1/token" in c -> token
                    else -> resposta("", 204)
                }
            }
        }
        servidor.start()
    }

    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun resposta(corpo: String, codigo: Int = 200) = MockResponse().setResponseCode(codigo).setBody(corpo)

    private fun postJson(id: String, texto: String, extra: String = "") =
        """{"id":"$id","texto":"$texto","criado_em":"2026-12-30T11:55:00Z","autor_id":"u-2","autor_usuario":"bia","autor_nome":"Bia Lima"$extra}"""

    private fun entrar(uid: String = "u-1", acesso: String = "ACESSO") = sessoes.gravar(Sessao(acesso, "RENOVA", agora / 1000 + 90_000, uid))

    private val api by lazy {
        SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), sessoes, { agora / 1000 }, permitirHttpEmTeste = true)
    }
    private val controle by lazy {
        ControladorWidget(api, cache, armazem, agenda, { naTela }, { manutencao }, { redesenhos++ }, { agora }, Dispatchers.IO)
    }

    private fun atualizar(manual: Boolean = false) = runBlocking { withTimeout(5_000) { controle.atualizar(manual) } }
    private fun lista(id: Int = 1) = controle.estado(id) as EstadoWidget.Lista

    private fun post(id: String = P1, texto: String = "oi", f: (PostFeed) -> PostFeed = { it }) =
        f(PostFeed(id, texto, "2026-12-30T11:55:00Z", autorId = "u-2", autorUsuario = "bia", autorNome = "Bia Lima"))

    // --- Regras puras ---

    @Test fun `aniversario nunca entra e nao tira lugar de um post`() {
        val posts = listOf(post("aniv") { it.copy(aniversario = CartaoAniversarioNoFeed("2026-12-30")) }) + (1..12).map { post("p$it") }
        val itens = LogicaWidget.itens(posts)
        assertEquals((1..10).map { "p$it" }, itens.map { it.id })
    }

    @Test fun `evento agenda e enquete viram uma linha simples sem autor onde o app tambem nao mostra`() {
        val ev = EventoNoFeed(id = "e", titulo = "Confraternização", inicio = "2027-01-02T12:00:00Z", terminaEm = "2027-01-02T14:00:00Z", local = "Sede")
        val itens = LogicaWidget.itens(
            listOf(post("a") { it.copy(evento = ev) }, post("b") { it.copy(evento = ev.copy(estado = "cancelado")) }, post("c") { it.copy(agenda = AvisoAgendaNoFeed("x", "diaria", "2026-12-30", "Diária 30/12")) }, post("D", "Pizza ou lanche?")),
            enquetes = setOf("d"),
        )
        assertEquals(listOf("Evento: Confraternização", "Evento cancelado: Confraternização", "Agenda: Diária 30/12", "Enquete: Pizza ou lanche?"), itens.map { it.texto })
        assertEquals(listOf(null, null, null, "Bia Lima"), itens.map { it.autor })
    }

    @Test fun `texto e encurtado sem partir emoji e sem quebra de linha`() {
        assertEquals("a b", LogicaWidget.encurtar(" a \n\n b "))
        val longo = LogicaWidget.encurtar("😀".repeat(200))
        assertEquals("😀".repeat(140) + "…", longo)
    }

    private fun item(texto: String = "Olá", fotos: Int = 0, tipo: TipoItem = TipoItem.POST, autor: String? = "Bia Lima") = ItemWidget("p", tipo, autor, texto, "2026-12-30T11:55:00Z", fotos)

    @Test fun `linha mostra autor quando e texto, com as fotos so contadas`() {
        val l = LogicaWidget.linha(item(fotos = 2), false, inicio)
        assertEquals("Bia Lima", l.titulo)
        assertEquals("há 5 min", l.quando)
        assertEquals("2 fotos · Olá", l.texto)
        assertEquals("Bia Lima, há 5 min: 2 fotos · Olá", l.descricao)
        assertEquals("1 foto", LogicaWidget.linha(item("", 1), false, inicio).texto)
        assertNull(LogicaWidget.linha(item(""), false, inicio).texto)
    }

    @Test fun `ocultar conteudo nao deixa passar texto nem titulo em nenhum tipo`() {
        for (i in listOf(item("SEGREDO", 1), item("Enquete: SEGREDO", tipo = TipoItem.ENQUETE), item("Evento: SEGREDO", tipo = TipoItem.EVENTO, autor = null), item("Agenda: SEGREDO", tipo = TipoItem.AGENDA, autor = null))) {
            val l = LogicaWidget.linha(i, true, inicio)
            assertFalse(l.toString(), "SEGREDO" in l.toString())
            assertNull(l.texto)
            assertNull(l.iniciaisDe)
        }
        assertEquals("Bia Lima publicou, há 5 min", LogicaWidget.linha(item(), true, inicio).descricao)
    }

    @Test fun `horarios em portugues`() {
        assertEquals("agora", LogicaWidget.quando("2026-12-30T11:59:50Z", inicio, ZoneOffset.UTC))
        assertEquals("em 01/12/2026", LogicaWidget.quando("2026-12-01T10:00:00Z", inicio, ZoneOffset.UTC))
        assertEquals("", LogicaWidget.quando("xx", inicio, ZoneOffset.UTC))
        assertEquals("Atualizado às 12:00", LogicaWidget.atualizado(agora, inicio, ZoneOffset.UTC))
        assertEquals("Atualizado em 30/12 às 12:00", LogicaWidget.atualizado(agora, inicio.plusSeconds(80_000), ZoneOffset.UTC))
    }

    @Test fun `configuracao vai e volta e valor estranho vale como nao configurado`() {
        val c = ConfigWidget("u-1", AbaFeed.SEGUINDO, true)
        assertEquals(c, ArmazemWidgetSp.decodificar(ArmazemWidgetSp.codificar(c)))
        for (ruim in listOf(null, "", "u-1", "u-1|outra|0", "|geral|0", "u-1|geral|2")) assertNull(ArmazemWidgetSp.decodificar(ruim))
    }

    // --- Atualização ---

    @Test fun `configurar busca so a aba escolhida e mostra os posts`() {
        entrar()
        assertTrue(controle.configurar(1, AbaFeed.GERAL, false))
        assertTrue(agenda.ligada)
        assertEquals(EstadoWidget.Desatualizado, controle.estado(1))
        assertEquals(Resultado.FEITO, atualizar())
        assertEquals("Olá, pessoal", lista().linhas.single().texto)
        assertEquals(1, pedidos.count { "feed_posts" in it })
        assertEquals(LogicaWidget.VALIDADE_MS, agenda.vence)
        assertFalse("nunca marca presença", pedidos.any { "presenca" in it })
    }

    @Test fun `varios widgets buscam cada aba uma vez so e cada um tem a sua configuracao`() {
        entrar(); naTela = setOf(1, 2, 3)
        controle.configurar(1, AbaFeed.GERAL, false); controle.configurar(2, AbaFeed.SEGUINDO, false); controle.configurar(3, AbaFeed.GERAL, true)
        feed = { if ("seguindo" in it) resposta("[${postJson(P2, "Do seguindo")}]") else resposta("[${postJson(P1, "Do geral")}]") }
        atualizar()
        assertEquals(2, pedidos.count { "feed_posts" in it })
        assertEquals("Do geral", lista(1).linhas.single().texto)
        assertEquals("Do seguindo", lista(2).linhas.single().texto)
        assertNull(lista(3).linhas.single().texto)
        assertEquals(listOf(1, 2, 3), controle.daConta().map { it.first })
    }

    @Test fun `post apagado some na atualizacao seguinte`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false)
        feed = { resposta("[${postJson(P1, "apagado")},${postJson(P2, "fica")}]") }
        atualizar()
        feed = { resposta("[${postJson(P2, "fica")}]") }
        atualizar()
        assertEquals(listOf(P2), lista().linhas.map { it.id })
    }

    @Test fun `sem widget na tela nada consulta o servidor e a agenda desliga`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        pedidos.clear(); naTela = emptySet()
        assertEquals(Resultado.SEM_WIDGET, atualizar())
        assertTrue(pedidos.isEmpty())
        assertFalse(agenda.ligada)
        assertNull(cache.lerWidget("u-1", AbaFeed.GERAL, agora))
        agenda.agora.clear(); controle.appCarregouFeed(true)
        assertTrue(agenda.agora.isEmpty())
    }

    @Test fun `falha de rede ou do servidor mantem o conteudo e tenta depois`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        for (r in listOf(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START), resposta("{}", 500))) {
            feed = { r }
            assertEquals(Resultado.TENTAR_DEPOIS, atualizar())
            assertEquals(1, lista().linhas.size)
        }
    }

    @Test fun `falha nas enquetes nao derruba a atualizacao`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); enquetes = resposta("{}", 500)
        assertEquals(Resultado.FEITO, atualizar())
        assertEquals(1, lista().linhas.size)
    }

    @Test fun `manutencao nao consulta o feed e mantem o conteudo ate o prazo`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        pedidos.clear(); manutencao = true
        assertEquals(Resultado.TENTAR_DEPOIS, atualizar())
        assertTrue(pedidos.isEmpty())
        assertEquals(1, lista().linhas.size)
    }

    @Test fun `depois de 24 horas o texto some mesmo sem internet e sai do aparelho`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        agora += LogicaWidget.VALIDADE_MS - 1000
        assertEquals(1, lista().linhas.size)
        agora += 1000; val antes = redesenhos
        controle.vencer()
        assertEquals(EstadoWidget.Desatualizado, controle.estado(1))
        assertEquals(antes + 1, redesenhos)
        assertNull(cache.lerWidget("u-1", AbaFeed.GERAL, agora - 1000))
    }

    @Test fun `relogio atrasado nao prolonga o prazo`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        agora -= 60_000
        assertEquals(EstadoWidget.Desatualizado, controle.estado(1))
    }

    // --- Acesso ---

    @Test fun `membro suspenso nao vira feed vazio e nao diz o motivo`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        cache.gravarPerfil("u-1", PerfilApp("u-1", "ana", "Ana", "membro", "ativo"), agora)
        // O banco responde sem linhas a quem não é mais membro ativo.
        perfil = resposta("[]"); feed = { resposta("[]") }
        assertEquals(Resultado.SEM_ACESSO, atualizar())
        assertEquals(EstadoWidget.Entrar, controle.estado(1))
        assertNull(cache.lerWidget("u-1", AbaFeed.GERAL, agora))
        assertNull(cache.lerPerfil("u-1", agora))
        // Reativado: a conferência seguinte devolve o conteúdo.
        perfil = resposta("""[{"id":"u-1","usuario":"ana","nome":"Ana","papel":"membro","status":"ativo"}]"""); feed = { resposta("[${postJson(P1, "voltou")}]") }
        atualizar()
        assertEquals("voltou", lista().linhas.single().texto)
    }

    @Test fun `perfil com outro estado tambem perde o conteudo`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        perfil = resposta("""[{"id":"u-1","usuario":"ana","nome":"Ana","papel":"membro","status":"suspenso"}]""")
        assertEquals(Resultado.SEM_ACESSO, atualizar())
        assertEquals(EstadoWidget.Entrar, controle.estado(1))
    }

    @Test fun `sessao expirada apaga widget e copia offline`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        cache.gravarFeed("u-1", AbaFeed.GERAL, listOf(post()), agora)
        perfil = resposta("{}", 401) // token recusado e a renovação também (400)
        assertEquals(Resultado.SEM_ACESSO, atualizar())
        assertNull(api.sessaoAtual)
        assertEquals(EstadoWidget.Entrar, controle.estado(1))
        assertNull(cache.lerFeed("u-1", AbaFeed.GERAL, agora))
    }

    @Test fun `administrador so com 2FA e ve o mesmo feed`() {
        perfil = resposta("""[{"id":"u-1","usuario":"ana","nome":"Ana","papel":"admin","status":"ativo"}]""")
        entrar(); controle.configurar(1, AbaFeed.GERAL, false)
        assertEquals(Resultado.SEM_ACESSO, atualizar())
        assertEquals(EstadoWidget.Entrar, controle.estado(1))
        assertFalse(pedidos.any { "feed_posts" in it })
        val carga = Base64.getUrlEncoder().withoutPadding().encodeToString("""{"aal":"aal2"}""".toByteArray())
        api.guardar(Sessao("x.$carga.y", "R", agora / 1000 + 9000, "u-1"))
        assertEquals(Resultado.FEITO, atualizar())
        assertEquals(1, lista().linhas.size)
        assertFalse(pedidos.any { "admin" in it || "denuncia" in it })
    }

    @Test fun `outra conta no aparelho precisa configurar e nao ve o que era da primeira`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        api.guardar(Sessao("B", "RB", agora / 1000 + 9000, "u-9"))
        assertEquals(EstadoWidget.Configurar, controle.estado(1))
        assertNull(controle.config(1))
        assertTrue(controle.daConta().isEmpty())
        pedidos.clear()
        atualizar()
        assertFalse("sem widget da conta, não busca feed", pedidos.any { "feed_posts" in it })
        assertEquals(EstadoWidget.Configurar, controle.estado(1))
    }

    @Test fun `conta trocada durante a consulta descarta o que chegou`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false)
        feed = { api.guardar(Sessao("B", "RB", agora / 1000 + 9000, "u-9")); resposta("[${postJson(P1, "da conta antiga")}]") }
        assertEquals(Resultado.SEM_ACESSO, atualizar())
        assertNull(cache.lerWidget("u-1", AbaFeed.GERAL, agora))
        assertEquals(EstadoWidget.Configurar, controle.estado(1))
    }

    @Test fun `sair da conta esconde o widget antes de qualquer resposta da rede`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar()
        var estadoAntesDaRede: EstadoWidget? = null
        val vm = SessaoViewModel(api, cache = cache, agoraMs = { agora }, antesDeSair = { estadoAntesDaRede = controle.estado(1) }, aoEncerrar = controle::saindo)
        runBlocking { withTimeout(5_000) { vm.estado.first { it is EstadoSessao.Logado } } }
        vm.sair()
        runBlocking { withTimeout(5_000) { vm.estado.first { it is EstadoSessao.Deslogado } } }
        assertEquals(EstadoWidget.Entrar, estadoAntesDaRede)
        assertEquals(EstadoWidget.Entrar, controle.estado(1))
        assertNull(cache.lerWidget("u-1", AbaFeed.GERAL, agora))
        // A escolha fica guardada: a mesma conta volta sem configurar de novo.
        assertNotNull(armazem.ler(1))
    }

    @Test fun `sem conta nao da para configurar`() {
        assertFalse(controle.configurar(1, AbaFeed.GERAL, false))
        assertNull(armazem.ler(1))
        assertEquals(EstadoWidget.Entrar, controle.estado(1))
        assertTrue(agenda.agora.isEmpty())
    }

    // --- Pedidos ---

    @Test fun `botao atualizar aceita um pedido por minuto`() {
        assertTrue(controle.pedirManual())
        assertFalse(controle.pedirManual())
        agora += LogicaWidget.INTERVALO_PEDIDO_MS
        assertTrue(controle.pedirManual())
        assertEquals(listOf(true, true), agenda.agora)
    }

    @Test fun `abrir o app nao repete uma atualizacao recente, mas mudanca num post sim`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false); atualizar(); agenda.agora.clear()
        controle.appCarregouFeed()
        assertTrue(agenda.agora.isEmpty())
        controle.appCarregouFeed(mudou = true)
        agora += LogicaWidget.INTERVALO_PEDIDO_MS
        controle.appCarregouFeed()
        assertEquals(2, agenda.agora.size)
    }

    @Test fun `atualizando so aparece no pedido manual e sempre termina`() {
        entrar(); controle.configurar(1, AbaFeed.GERAL, false)
        var visto = false
        feed = { visto = controle.atualizando.value; resposta("{}", 500) }
        atualizar(manual = true)
        assertTrue(visto)
        assertFalse(controle.atualizando.value)
        atualizar()
        assertFalse(visto)
    }

    @Test fun `o feed do app avisa o widget ao carregar e com sinal de mudanca ao atualizar`() {
        val avisos = ArrayList<Boolean>()
        val fonte = object : FonteFeed { override suspend fun feed(aba: AbaFeed, cursor: CursorFeed?, tamanho: Int) = PaginaFeed(emptyList(), null) }
        val vm = FeedViewModel(fonte, {}, "u-1", io = Dispatchers.Main, aoAtualizar = { avisos += it })
        vm.atualizar()
        assertEquals(listOf(false, true), avisos)
    }

    @Test fun `entrar de novo libera o widget e a configuracao mesmo sem widget na tela`() {
        entrar(); naTela = emptySet()
        controle.saindo()
        assertFalse(controle.configurar(1, AbaFeed.GERAL, false))
        controle.entrou()
        assertTrue(controle.configurar(1, AbaFeed.GERAL, false))
        val antes = redesenhos
        controle.entrou()
        assertEquals("sem mudança não redesenha", antes, redesenhos)
    }

    @Test fun `destino do toque so aceita post valido aba conhecida ou publicar`() {
        for (d in listOf(DestinoWidget.Post(P1), DestinoWidget.Feed(AbaFeed.SEGUINDO), DestinoWidget.Publicar)) assertEquals(d, DestinoWidget.decodificar(d.codificar()))
        for (ruim in listOf(null, "", "post:", "post:1", "post:$P1/x", "post:$P1\n", "feed:admin", "https://exemplo.invalid", "PUBLICAR")) assertNull(ruim, DestinoWidget.decodificar(ruim))
    }

    private class FontePost(var post: PostFeed?, val lista: List<PostFeed>) : FonteFeed {
        var semRede = false
        override suspend fun feed(aba: AbaFeed, cursor: CursorFeed?, tamanho: Int) = PaginaFeed(lista, null)
        override suspend fun postPorId(id: String): PostFeed? = if (semRede) throw ErroApi(ErroApi.Tipo.SEM_REDE) else post
    }

    @Test fun `post apagado aberto pelo widget avisa em vez de abrir a copia carregada`() {
        val fonte = FontePost(null, listOf(post()))
        val vm = FeedViewModel(fonte, {}, "u-1", io = Dispatchers.Main)
        var aberto: String? = null
        vm.abrirPostPorId(P1, conferir = true) { aberto = it }
        assertNull(aberto)
        assertEquals("Este post não está mais disponível.", vm.estado.value.aviso)
        // Sem internet vale o que já está na tela; pela notificação nada muda.
        fonte.semRede = true
        vm.abrirPostPorId(P1, conferir = true) { aberto = it }
        assertEquals(P1, aberto)
        aberto = null
        vm.abrirPostPorId(P2, conferir = true) { aberto = it }
        assertNull(aberto)
        vm.abrirPostPorId(P1) { aberto = it }
        assertEquals(P1, aberto)
    }

    private companion object {
        const val P1 = "11111111-1111-4111-8111-111111111111"
        const val P2 = "22222222-2222-4222-8222-222222222222"
    }
}
