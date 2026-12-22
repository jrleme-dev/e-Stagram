package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.imagem.PerfilImagem
import br.com.jrlemedev.estagram.imagem.ProcessadorImagem
import br.com.jrlemedev.estagram.instants.InstantsViewModel
import br.com.jrlemedev.estagram.instants.ReacaoInstant
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteInstants
import br.com.jrlemedev.estagram.rede.FontePosts
import br.com.jrlemedev.estagram.rede.ImagemPreparada
import br.com.jrlemedev.estagram.rede.InstantAberto
import br.com.jrlemedev.estagram.rede.InstantEnviado
import br.com.jrlemedev.estagram.rede.InstantRecebido
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
import br.com.jrlemedev.estagram.rede.PaginaComentarios
import br.com.jrlemedev.estagram.rede.SupabaseApi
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
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

class InstantsTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val inst = "22222222-2222-4222-8222-222222222222"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun ok(corpo: String) = servidor.enqueue(MockResponse().setBody(corpo))

    // --- Perfil de imagem ---
    @Test fun `perfil de instant e jpeg ate 1280 e 1 MB`() {
        assertTrue(PerfilImagem.INSTANT.jpeg); assertEquals(1280, PerfilImagem.INSTANT.ladoMaximo)
        assertTrue(PerfilImagem.INSTANT.bytesMaximos < 1_048_576)
        assertFalse(PerfilImagem.POST.jpeg)
    }

    // --- API ---
    @Test fun `abrir chama a funcao e valida o id`() = runBlocking {
        ok("""{"arquivo_path":"$eu/$inst.jpg","legenda":"oi","autor_usuario":"ana","autor_nome":"Ana"}""")
        val a = api().abrirInstant(inst)
        assertEquals("/rest/v1/rpc/abrir_instant", servidor.takeRequest().path)
        assertEquals("ana", a.autorUsuario)
        try { api().abrirInstant("x"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `baixar assina por 30 segundos e so aceita caminho no formato`() = runBlocking {
        try { api().baixarInstant("../../x.jpg"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
        assertEquals(0, servidor.requestCount)
        ok("""{"signedURL":"/object/sign/instants/$eu/$inst.jpg?token=abc"}""")
        servidor.enqueue(MockResponse().setBody("JPEGDATA"))
        val bytes = api().baixarInstant("$eu/$inst.jpg")
        assertEquals("JPEGDATA", String(bytes))
        val assinar = servidor.takeRequest()
        assertEquals("/storage/v1/object/sign/instants/$eu/$inst.jpg", assinar.path)
        assertTrue(assinar.body.readUtf8().contains("\"expiresIn\":30"))
    }

    @Test fun `url assinada de outro balde e recusada`() = runBlocking {
        ok("""{"signedURL":"/object/sign/posts/$eu/$inst.jpg?token=abc"}""")
        try { api().baixarInstant("$eu/$inst.jpg"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `enviar sobe o arquivo com nome gerado e chama enviar_instant`() = runBlocking {
        ok("{}"); ok("3")
        val n = api().enviarInstant(inst, byteArrayOf(1, 2), "legenda")
        assertEquals(3, n)
        val sobe = servidor.takeRequest()
        assertEquals("/storage/v1/object/instants/$eu/$inst.jpg", sobe.path)
        assertEquals("false", sobe.getHeader("x-upsert")); assertEquals("image/jpeg", sobe.getHeader("Content-Type"))
        val rpc = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/enviar_instant", rpc.path)
        assertTrue(rpc.body.readUtf8().contains("legenda"))
    }

    @Test fun `enviar recusado pelo banco apaga o arquivo`() = runBlocking {
        ok("{}")
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"message":"sem_destinatarios"}"""))
        ok("[]")
        try { api().enviarInstant(inst, byteArrayOf(1), null); fail() } catch (e: ErroApi) { assertEquals("sem_destinatarios", e.codigo) }
        servidor.takeRequest(); servidor.takeRequest()
        val apagar = servidor.takeRequest()
        assertEquals("DELETE", apagar.method); assertEquals("/storage/v1/object/instants", apagar.path)
    }

    @Test fun `desfazer apaga o arquivo devolvido pelo banco`() = runBlocking {
        ok("\"$eu/$inst.jpg\""); ok("[]")
        api().desfazerInstant(inst)
        assertEquals("/rest/v1/rpc/desfazer_instant", servidor.takeRequest().path)
        val apagar = servidor.takeRequest()
        assertEquals("DELETE", apagar.method); assertTrue(apagar.body.readUtf8().contains("$eu/$inst.jpg"))
    }

    @Test fun `reagir so aceita reacao da lista e silenciar resolve o id pelo usuario`() = runBlocking {
        try { api().reagirInstant(inst, "<b>"); fail() } catch (_: IllegalArgumentException) { }
        ok("null"); api().reagirInstant(inst, "fogo")
        assertTrue(servidor.takeRequest().body.readUtf8().contains("fogo"))
        ok("""[{"id":"$eu"}]"""); ok("null")
        api().silenciarInstants("ana")
        assertTrue(servidor.takeRequest().path!!.contains("usuario=eq.ana"))
        assertEquals("/rest/v1/rpc/silenciar_instants", servidor.takeRequest().path)
        try { api().silenciarInstants("a&b"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `denunciar aceita tipo instant`() = runBlocking {
        ok("null"); api().denunciar("instant", inst, MotivoDenuncia.IMPROPRIO, null)
        assertTrue(servidor.takeRequest().body.readUtf8().contains("\"p_tipo\":\"instant\""))
    }

    // --- ViewModel ---
    private class Fonte : FonteInstants {
        var recebidos = mutableListOf(InstantRecebido("a", "ana", "Ana", "2026-01-01T10:00:00Z", "2026-01-02T10:00:00Z"))
        var abertos = 0; var erroAbrir: ErroApi? = null; var erroEnviar: ErroApi? = null
        var enviados = mutableListOf<Triple<String, Int, String?>>(); var desfeitos = mutableListOf<String>(); var reacoes = mutableListOf<String>(); var silenciou = mutableListOf<String>()
        override suspend fun instantsRecebidos() = recebidos.toList()
        override suspend fun instantsEnviados() = emptyList<InstantEnviado>()
        override suspend fun abrirInstant(id: String): InstantAberto { erroAbrir?.let { throw it }; abertos++; return InstantAberto("p/$id.jpg", "legenda", "ana", "Ana") }
        override suspend fun baixarInstant(arquivoPath: String) = byteArrayOf(9, 9)
        override suspend fun reagirInstant(id: String, reacao: String) { reacoes += reacao }
        override suspend fun enviarInstant(id: String, jpeg: ByteArray, legenda: String?): Int { erroEnviar?.let { throw it }; enviados += Triple(id, jpeg.size, legenda); return 2 }
        override suspend fun desfazerInstant(id: String) { desfeitos += id }
        override suspend fun silenciarInstants(usuario: String) { silenciou += usuario; recebidos.removeAll { it.autorUsuario == usuario } }
        var consultasDestinatarios = 0
        override suspend fun instantDestinatarios(id: String): List<br.com.jrlemedev.estagram.rede.DestinatarioInstant> {
            consultasDestinatarios++
            return listOf(br.com.jrlemedev.estagram.rede.DestinatarioInstant("bia", "Bia", null, null), br.com.jrlemedev.estagram.rede.DestinatarioInstant("caio", "Caio", "2026-01-01T10:05:00Z", "fogo"))
        }
    }
    private class Acoes : FontePosts {
        var denuncias = mutableListOf<String>()
        override suspend fun curtir(postId: String) = 0
        override suspend fun descurtir(postId: String) = 0
        override suspend fun comentarios(postId: String, cursor: CursorFeed?, tamanho: Int): PaginaComentarios = throw UnsupportedOperationException()
        override suspend fun comentar(id: String, postId: String, texto: String) {}
        override suspend fun removerComentario(id: String) {}
        override suspend fun editarPost(id: String, texto: String) {}
        override suspend fun removerPost(id: String) {}
        override suspend fun denunciar(tipo: String, alvo: String, motivo: MotivoDenuncia, detalhe: String?) { denuncias += "$tipo:$alvo" }
    }
    private class Proc(var pronta: ImagemPreparada? = ImagemPreparada(byteArrayOf(1, 2, 3), 10, 10)) : ProcessadorImagem {
        override suspend fun preparar(origem: String) = pronta
    }
    private fun vm(f: Fonte = Fonte(), a: Acoes = Acoes(), p: Proc = Proc(), saiu: () -> Unit = {}) =
        InstantsViewModel(f, a, p, saiu, espera = {}, novoId = { "novo" })

    @Test fun `abrir mostra a imagem uma vez, tira da caixa e fechar descarta a imagem`() {
        val f = Fonte(); val m = vm(f)
        m.atualizarRecebidos(); assertEquals(1, m.estado.value.pendentes)
        m.abrir("a")
        assertNotNull(m.estado.value.visto); assertEquals(0, m.estado.value.pendentes); assertEquals(1, f.abertos)
        m.abrir("a")
        assertEquals(1, f.abertos)
        m.fechar(); assertNull(m.estado.value.visto)
    }

    @Test fun `instant indisponivel some da lista e avisa`() {
        val f = Fonte().apply { erroAbrir = ErroApi(ErroApi.Tipo.SERVIDOR, "instant_indisponivel") }
        val m = vm(f); m.atualizarRecebidos(); m.abrir("a")
        assertNull(m.estado.value.visto); assertEquals(0, m.estado.value.pendentes)
        assertEquals("Este Instant não está mais disponível.", m.estado.value.aviso)
    }

    @Test fun `reagir so uma vez e denunciar usa o tipo instant`() {
        val f = Fonte(); val a = Acoes(); val m = vm(f, a)
        m.abrir("a"); m.reagir(ReacaoInstant.FOGO); m.reagir(ReacaoInstant.RISO)
        assertEquals(listOf("fogo"), f.reacoes); assertEquals(ReacaoInstant.FOGO, m.estado.value.visto?.reacao)
        var fim = false
        m.denunciar(MotivoDenuncia.ASSEDIO, "x") { fim = true }
        assertTrue(fim); assertEquals(listOf("instant:a"), a.denuncias)
        m.silenciarRemetente {}; assertEquals(listOf("ana"), f.silenciou)
    }

    @Test fun `enviar prepara, sobe com legenda e deixa desfazer`() {
        val f = Fonte(); val m = vm(f); var fim = false
        m.enviar("content://foto", "  oi  ") { fim = true }
        assertTrue(fim); assertEquals(Triple("novo", 3, "oi"), f.enviados.single())
        assertEquals("Instant enviado para 2 pessoas.", m.estado.value.aviso)
    }

    @Test fun `envio so conclui com a contagem real e desfazer marca como desfeito`() {
        val f = Fonte(); val m = InstantsViewModel(f, Acoes(), Proc(), {}, espera = { kotlinx.coroutines.awaitCancellation() }, novoId = { "novo" })
        assertNull(m.estado.value.enviadoPara)
        m.enviar("content://foto", "") {}
        assertEquals(2, m.estado.value.enviadoPara); assertEquals("novo", m.estado.value.desfazivel)
        m.desfazer()
        assertEquals(listOf("novo"), f.desfeitos); assertTrue(m.estado.value.desfeito)
        m.concluirEnvio()
        assertNull(m.estado.value.enviadoPara); assertFalse(m.estado.value.desfeito)
    }

    @Test fun `repetir o envio da mesma foto apos falha usa a mesma chave`() {
        var n = 0
        val f = Fonte().apply { erroEnviar = ErroApi(ErroApi.Tipo.SEM_REDE) }
        val m = InstantsViewModel(f, Acoes(), Proc(), {}, espera = {}, novoId = { "id${++n}" })
        m.enviar("content://foto", "") {}
        assertTrue(f.enviados.isEmpty())
        f.erroEnviar = null
        m.enviar("content://foto", "") {}
        assertEquals("id1", f.enviados.single().first)
        // outra foto, outra chave
        m.enviar("content://outra", "") {}
        assertEquals("id2", f.enviados.last().first)
    }

    @Test fun `falha de rede ao enviar mantem a tela de envio (sem sucesso falso)`() {
        val f = Fonte().apply { erroEnviar = ErroApi(ErroApi.Tipo.SEM_REDE) }
        val m = vm(f); var fim = false
        m.enviar("content://x", "") { fim = true }
        assertFalse(fim); assertNull(m.estado.value.enviadoPara)
    }

    @Test fun `silenciar da central tira os pendentes da pessoa e destinatarios carregam uma vez`() {
        val f = Fonte(); val m = vm(f)
        m.atualizarRecebidos(); assertEquals(1, m.estado.value.pendentes)
        m.silenciar("ana")
        assertEquals(listOf("ana"), f.silenciou); assertEquals(0, m.estado.value.pendentes)
        m.carregarDestinatarios("e1"); m.carregarDestinatarios("e1")
        assertEquals(1, f.consultasDestinatarios); assertEquals(2, m.estado.value.destinatarios["e1"]?.size)
    }

    @Test fun `legenda grande ou foto invalida nao chegam a rede`() {
        val f = Fonte(); val p = Proc(); val m = vm(f, p = p)
        m.enviar("content://x", "a".repeat(101)) {}
        assertTrue(f.enviados.isEmpty()); assertNotNull(m.estado.value.aviso)
        p.pronta = null
        m.enviar("content://x", "") {}
        assertTrue(f.enviados.isEmpty()); assertFalse(m.estado.value.enviando)
    }

    @Test fun `erro ao enviar vira mensagem fixa e sessao expirada sai`() {
        var saiu = 0
        val f = Fonte().apply { erroEnviar = ErroApi(ErroApi.Tipo.SERVIDOR, "sem_destinatarios") }
        val m = vm(f, saiu = { saiu++ })
        m.enviar("content://x", "") {}
        assertTrue(m.estado.value.aviso!!.startsWith("Você ainda não tem seguidores mútuos")); assertFalse(m.estado.value.enviando)
        f.erroEnviar = ErroApi(ErroApi.Tipo.SESSAO_EXPIRADA)
        m.enviar("content://x", "") {}
        assertEquals(1, saiu)
    }
}
