package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Sessao
import br.com.jrlemedev.estagram.ui.Destino
import br.com.jrlemedev.estagram.ui.ModoTema
import br.com.jrlemedev.estagram.ui.Icones
import br.com.jrlemedev.estagram.ui.iniciais
import kotlinx.coroutines.runBlocking
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class LayoutEImagensTest {
    private lateinit var servidor: MockWebServer
    private val agoraS = 1_000_000L
    private val uuidA = "11111111-1111-1111-1111-111111111111"
    private val uuidB = "22222222-2222-2222-2222-222222222222"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val a = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", agoraS + 3600, "u-1")) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), a, { agoraS }, permitirHttpEmTeste = true)
    }

    @Test fun `iniciais do nome`() {
        assertEquals("MS", iniciais("Mariana Souza"))
        assertEquals("AL", iniciais("  ana   maria  lima "))
        assertEquals("J", iniciais("Júnior"))
        assertEquals("?", iniciais("   "))
    }

    @Test fun `cinco destinos na ordem do documento de UI`() {
        // UI-UX Android v2.0: rótulo visível "Avisos"; o nome acessível continua "Notificações".
        assertEquals(listOf("Início", "Pessoas", "Publicar", "Avisos", "Perfil"), Destino.entries.map { it.rotulo })
        assertEquals(listOf("Início", "Pessoas", "Publicar", "Notificações", "Perfil"), Destino.entries.map { it.rotuloAcessivel })
    }

    @Test fun `modo de tema desconhecido volta para o sistema`() {
        assertEquals(ModoTema.SISTEMA, ModoTema.de(null))
        assertEquals(ModoTema.SISTEMA, ModoTema.de("roxo"))
        assertEquals(ModoTema.ESCURO, ModoTema.de("escuro"))
        assertEquals(ModoTema.CLARO, ModoTema.de("claro"))
    }

    @Test fun `todos os icones montam`() {
        listOf(
            Icones.Inicio, Icones.Busca, Icones.Mais, Icones.Coracao, Icones.CoracaoCheio, Icones.Comentario, Icones.Sino,
            Icones.Pessoa, Icones.Pessoas, Icones.Imagem, Icones.Opcoes, Icones.Sair, Icones.Info,
        ).forEach { assertTrue(it.name, it.root.size > 0) }
    }

    @Test fun `urls assinadas so valem para este projeto e este bucket`() = runBlocking {
        val bom = "$uuidA/$uuidB/0.webp"
        val outro = "$uuidA/$uuidB/1.webp"
        servidor.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """[{"path":"$bom","signedURL":"/object/sign/posts/$bom?token=T"},
                   {"path":"$outro","signedURL":"https://evil.example/x.webp"},
                   {"path":"intruso.webp","signedURL":"/object/sign/posts/intruso.webp?token=T"}]""",
            ),
        )
        val r = api().urlsAssinadasDePosts(listOf(bom, outro, "../../segredo.webp", "a b/c.webp"))
        assertEquals(setOf(bom), r.keys)
        assertTrue(r.getValue(bom).startsWith(servidor.url("/storage/v1/object/sign/posts/").toString()))
        val req = servidor.takeRequest()
        assertEquals("/storage/v1/object/sign/posts", req.path)
        assertEquals("Bearer ACESSO", req.getHeader("Authorization"))
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains(bom) && corpo.contains("300") && !corpo.contains("segredo") && !corpo.contains("a b"))
    }

    @Test fun `sem caminho valido nao chama o servidor`() = runBlocking {
        assertTrue(api().urlsAssinadasDePosts(listOf("../x.webp", "x.exe")).isEmpty())
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `baixar imagem recusa host de fora e resposta enorme`() = runBlocking {
        try { api().baixarImagem("https://evil.example/x.webp"); throw AssertionError("deveria recusar") }
        catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }

        servidor.enqueue(MockResponse().setResponseCode(200).setBody("IMG"))
        assertEquals("IMG", String(api().baixarImagem(servidor.url("/storage/v1/object/sign/posts/a.webp?token=T").toString())))

        servidor.enqueue(MockResponse().setResponseCode(200).setBody(okio.Buffer().write(ByteArray(8 * 1024 * 1024 + 10))))
        try { api().baixarImagem(servidor.url("/x.webp").toString()); throw AssertionError("deveria recusar") }
        catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }
}
