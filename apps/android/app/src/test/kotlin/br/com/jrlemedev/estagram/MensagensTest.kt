package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.mensagens.ConversaViewModel
import br.com.jrlemedev.estagram.mensagens.ConversasViewModel
import br.com.jrlemedev.estagram.mensagens.LogicaMensagens
import br.com.jrlemedev.estagram.rede.BloqueadoApp
import br.com.jrlemedev.estagram.rede.ContatoApp
import br.com.jrlemedev.estagram.rede.ConversaApp
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.EstadoConversaApp
import br.com.jrlemedev.estagram.rede.FonteMensagens
import br.com.jrlemedev.estagram.rede.MensagemApp
import br.com.jrlemedev.estagram.rede.MotivoDenuncia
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
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class MensagensTest {
    private lateinit var servidor: MockWebServer
    private val uid = "11111111-1111-4111-8111-111111111111"
    private val conv = "22222222-2222-4222-8222-222222222222"
    private val outro = "33333333-3333-4333-8333-333333333333"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, uid)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun m(id: Long, minha: Boolean = false, texto: String? = "oi", atualizada: String = "2026-01-01T10:00:00Z", removida: String? = null, pendente: Boolean = false) =
        MensagemApp(id = id, minha = minha, texto = texto, criadaEm = "2026-01-01T10:00:00Z", atualizadaEm = atualizada, removidaEm = removida, pendente = pendente)

    // --- Regras puras ---
    @Test fun `texto aparado, de 1 a 1000 pontos e sem controle`() {
        assertEquals("oi", LogicaMensagens.texto("  oi \r\n"))
        assertNull(LogicaMensagens.texto("   "))
        assertNull(LogicaMensagens.texto("a\u0000b"))
        assertNotNull(LogicaMensagens.texto("a".repeat(1000)))
        assertNull(LogicaMensagens.texto("a".repeat(1001)))
        // Emoji conta como um ponto de código (não dois).
        assertNotNull(LogicaMensagens.texto("😀".repeat(1000)))
        assertNull(LogicaMensagens.texto("😀".repeat(1001)))
    }

    @Test fun `mesclar substitui por id, ordena e deixa pendentes no fim`() {
        val atual = listOf(m(1), m(2, texto = "velho"))
        val r = LogicaMensagens.mesclar(atual, listOf(m(2, texto = "novo"), m(3), m(-1, pendente = true)))
        assertEquals(listOf(1L, 2L, 3L, -1L), r.map { it.id })
        assertEquals("novo", r[1].texto)
        assertEquals(atual, LogicaMensagens.mesclar(atual, emptyList()))
    }

    @Test fun `marcas ignoram pendentes`() {
        val (id, desde) = LogicaMensagens.marcas(listOf(m(1, atualizada = "2026-01-01T10:00:00Z"), m(5, atualizada = "2026-01-02T10:00:00Z"), m(-1, pendente = true, atualizada = "2030-01-01T00:00:00Z")))
        assertEquals(5L, id); assertEquals("2026-01-02T10:00:00Z", desde)
        assertEquals(null to null, LogicaMensagens.marcas(emptyList()))
    }

    @Test fun `intervalo cresce com a conversa parada`() {
        assertEquals(3_000, LogicaMensagens.intervaloMs(0)); assertEquals(5_000, LogicaMensagens.intervaloMs(120_000)); assertEquals(10_000, LogicaMensagens.intervaloMs(3_600_000))
    }

    @Test fun `edicao so da propria mensagem, dentro de 30 minutos e nao apagada`() {
        val criada = java.time.OffsetDateTime.parse("2026-01-01T10:00:00Z").toEpochSecond()
        assertTrue(LogicaMensagens.podeEditar(m(1, minha = true), criada + 29 * 60))
        assertFalse(LogicaMensagens.podeEditar(m(1, minha = true), criada + 30 * 60))
        assertFalse(LogicaMensagens.podeEditar(m(1, minha = false), criada + 60))
        assertFalse(LogicaMensagens.podeEditar(m(1, minha = true, removida = "2026-01-01T10:01:00Z"), criada + 60))
        assertFalse(LogicaMensagens.podeEditar(m(-1, minha = true, pendente = true), criada + 60))
    }

    @Test fun `erros do banco viram frases fixas`() {
        assertEquals("Limite de conversas atingido. Tente mais tarde.", LogicaMensagens.erro(ErroApi(ErroApi.Tipo.LIMITE, "limite_conversas")))
        assertEquals("Só dá para editar até 30 minutos depois de enviar.", LogicaMensagens.erro(ErroApi(ErroApi.Tipo.SERVIDOR, "mensagem_nao_editavel")))
        assertEquals("Não foi possível concluir. Tente novamente.", LogicaMensagens.erro(ErroApi(ErroApi.Tipo.SERVIDOR, "<script>")))
    }

    // --- API ---
    @Test fun `conversas, estado e mensagens decodificam e pedem as funcoes certas`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("""[{"conversa_id":"$conv","outro_id":"$outro","outro_usuario":"ana","outro_nome":"Ana","outro_indisponivel":false,"ultima_id":9,"ultimo_texto":"oi","ultima_removida":false,"ultima_minha":true,"ultima_em":"2026-01-01T10:00:00Z","nao_lidas":2,"silenciada":false,"pode_enviar":true},{"conversa_id":"lixo"}]"""))
        val l = api().conversas()
        assertEquals("/rest/v1/rpc/listar_conversas", servidor.takeRequest().path)
        assertEquals(1, l.size); assertEquals(2, l[0].naoLidas)

        servidor.enqueue(MockResponse().setBody("""[{"outro_id":"$outro","outro_usuario":"ana","outro_nome":"Ana","outro_indisponivel":false,"pode_enviar":true,"silenciada":false,"nao_lidas":0,"outro_lido_ate":7}]"""))
        assertEquals(7L, api().estadoConversa(conv).outroLidoAte)
        assertTrue(servidor.takeRequest().body.readUtf8().contains("\"p_conversa\":\"$conv\""))

        servidor.enqueue(MockResponse().setBody("""[{"id":8,"minha":false,"texto":"e aí","criada_em":"2026-01-01T10:00:00Z","atualizada_em":"2026-01-01T10:00:00Z"}]"""))
        val ms = api().mensagens(conv, null, 5, "2026-01-01T09:00:00Z", 500)
        val corpo = servidor.takeRequest().body.readUtf8()
        assertTrue(corpo.contains("\"p_depois\":5") && corpo.contains("p_desde") && corpo.contains("\"p_limite\":100"))
        assertEquals("e aí", ms[0].texto)
    }

    @Test fun `envio manda o id do cliente, a resposta e devolve o id`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("42"))
        val id = api().enviarMensagem(conv, outro, "oi", 7)
        val corpo = servidor.takeRequest().body.readUtf8()
        assertEquals(42L, id)
        assertTrue(corpo.contains("\"p_id_cliente\":\"$outro\"") && corpo.contains("\"p_resposta_a\":7") && corpo.contains("\"p_texto\":\"oi\""))
    }

    @Test fun `ids fora do formato nunca saem do aparelho`() = runBlocking {
        val a = api()
        for (f in listOf<suspend () -> Unit>(
            { a.estadoConversa("../x") }, { a.iniciarConversa("x") }, { a.bloquear("1 or 1=1") }, { a.apagarMensagem(0) }, { a.mensagens(conv, null, null, "ontem", 10) },
        )) { try { f(); org.junit.Assert.fail("deveria recusar") } catch (_: Exception) {} }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `iniciar conversa so aceita uuid na resposta`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("\"$conv\"")); assertEquals(conv, api().iniciarConversa(outro))
        servidor.enqueue(MockResponse().setBody("\"../x\""))
        try { api().iniciarConversa(outro); org.junit.Assert.fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `codigos de mensagens passam e outros viram erro generico`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"message":"limite_mensagens"}"""))
        try { api().enviarMensagem(conv, outro, "oi", null); org.junit.Assert.fail() } catch (e: ErroApi) { assertEquals("limite_mensagens", e.codigo) }
    }

    @Test fun `bloqueados filtram linhas com id ou usuario invalidos`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("""[{"perfil_id":"$outro","usuario":"ana","nome":"Ana","desde":"2026-01-01T00:00:00Z"},{"perfil_id":"$uid","usuario":"A B","nome":"x"}]"""))
        assertEquals(listOf("ana"), api().bloqueados().map { it.usuario })
    }

    // --- ViewModels ---
    private class Falsa : FonteMensagens {
        var msgs = mutableListOf<MensagemApp>()
        var falhaEnvio: ErroApi? = null
        val enviados = mutableListOf<Triple<String, String, Long?>>()
        var lidas = mutableListOf<Long>()
        var bloqueados = mutableListOf(BloqueadoApp("33333333-3333-4333-8333-333333333333", "ana", "Ana"))
        var naoLidasN = 3
        var estado = EstadoConversaApp("33333333-3333-4333-8333-333333333333", "ana", "Ana", false, true, false, 0, null)
        override suspend fun conversas() = listOf(ConversaApp("22222222-2222-4222-8222-222222222222", naoLidas = 2), ConversaApp("44444444-4444-4444-8444-444444444444", naoLidas = 5, silenciada = true))
        override suspend fun estadoConversa(conversa: String) = estado
        override suspend fun mensagens(conversa: String, antes: Long?, depois: Long?, desde: String?, limite: Int): List<MensagemApp> =
            if (depois == null && desde == null) msgs.sortedByDescending { it.id }.take(limite) else msgs.filter { it.id > (depois ?: 0) || (desde != null && it.atualizadaEm > desde) }
        override suspend fun iniciarConversa(perfilId: String) = "22222222-2222-4222-8222-222222222222"
        override suspend fun contatosMutuos(busca: String?): List<ContatoApp> = emptyList()
        override suspend fun enviarMensagem(conversa: String, idCliente: String, texto: String, respostaA: Long?): Long {
            falhaEnvio?.let { throw it }
            enviados += Triple(idCliente, texto, respostaA)
            val id = (msgs.maxOfOrNull { it.id } ?: 0) + 1
            msgs += MensagemApp(id, true, texto, criadaEm = "2026-01-01T10:00:00Z")
            return id
        }
        override suspend fun marcarLida(conversa: String, ate: Long) { lidas += ate }
        override suspend fun mensagensNaoLidas() = naoLidasN
        override suspend fun editarMensagem(id: Long, texto: String) { msgs.replaceAll { if (it.id == id) it.copy(texto = texto, editadaEm = "2026-01-01T10:05:00Z") else it } }
        override suspend fun apagarMensagem(id: Long) { msgs.replaceAll { if (it.id == id) it.copy(texto = null, removidaEm = "2026-01-01T10:05:00Z", atualizadaEm = "2026-01-01T10:05:00Z") else it } }
        override suspend fun ocultarConversa(conversa: String) {}
        override suspend fun silenciarConversa(conversa: String, silenciar: Boolean) {}
        override suspend fun bloquear(perfilId: String) {}
        override suspend fun desbloquear(perfilId: String) { bloqueados.removeAll { it.id == perfilId } }
        override suspend fun bloqueados() = bloqueados.toList()
        override suspend fun confirmarLeitura() = true
        override suspend fun definirConfirmarLeitura(ativo: Boolean) {}
        override suspend fun denunciarMensagem(id: Long, motivo: MotivoDenuncia, detalhe: String?) {}
    }

    private val idConv = "22222222-2222-4222-8222-222222222222"

    @Test fun `caixa de entrada - selo soma so as conversas nao silenciadas`() {
        val vm = ConversasViewModel(Falsa()) {}
        vm.atualizar()
        assertEquals(2, vm.estado.value.naoLidas); assertEquals(2, vm.estado.value.conversas.size)
    }

    @Test fun `desbloquear tira da lista`() {
        val vm = ConversasViewModel(Falsa()) {}
        vm.carregarConfiguracao()
        assertEquals(1, vm.estado.value.bloqueados.size)
        vm.desbloquear(vm.estado.value.bloqueados[0])
        assertTrue(vm.estado.value.bloqueados.isEmpty())
    }

    @Test fun `conversa carrega em ordem, marca lida a ultima do outro e envia com id do aparelho`() {
        val f = Falsa().also { it.msgs = mutableListOf(m(1), m(2, minha = true), m(3)) }
        var n = 0
        val vm = ConversaViewModel(f, idConv, {}, novoId = { "id-${++n}" })
        vm.carregar()
        assertEquals(listOf(1L, 2L, 3L), vm.estado.value.mensagens.map { it.id })
        assertEquals(listOf(3L), f.lidas)
        var ok = false
        vm.enviar("  olá  ", null, null) { ok = it }
        assertTrue(ok)
        assertEquals(Triple("id-1", "olá", null), f.enviados[0])
        assertEquals(listOf(1L, 2L, 3L, 4L), vm.estado.value.mensagens.map { it.id })
        assertTrue(vm.estado.value.mensagens.none { it.pendente })
    }

    @Test fun `envio com falha tira a provisoria e mostra frase fixa`() {
        val f = Falsa().also { it.falhaEnvio = ErroApi(ErroApi.Tipo.LIMITE, "limite_mensagens") }
        val vm = ConversaViewModel(f, idConv, {})
        vm.carregar()
        var ok: Boolean? = null
        vm.enviar("oi", null, null) { ok = it }
        assertEquals(false, ok)
        assertTrue(vm.estado.value.mensagens.isEmpty())
        assertEquals("Muitas mensagens em pouco tempo. Aguarde um pouco e tente de novo.", vm.estado.value.aviso)
    }

    @Test fun `texto invalido nem chega a rede`() {
        val f = Falsa(); val vm = ConversaViewModel(f, idConv, {}); vm.carregar()
        var ok: Boolean? = null
        vm.enviar("   ", null, null) { ok = it }
        assertEquals(false, ok); assertTrue(f.enviados.isEmpty())
    }

    @Test fun `sondagem traz so o novo e as alteracoes e edicao e apagar refletem`() = runBlocking {
        val f = Falsa().also { it.msgs = mutableListOf(m(1)) }
        val vm = ConversaViewModel(f, idConv, {})
        vm.carregar()
        f.msgs += m(2)
        vm.sondarAgora()
        assertEquals(listOf(1L, 2L), vm.estado.value.mensagens.map { it.id })
        vm.apagar(vm.estado.value.mensagens[1])
        assertNotNull(vm.estado.value.mensagens[1].removidaEm)
    }

    @Test fun `conta indisponivel bloqueia o envio`() {
        val f = Falsa().also { it.estado = it.estado.copy(indisponivel = true, podeEnviar = false) }
        val vm = ConversaViewModel(f, idConv, {}); vm.carregar()
        assertTrue(vm.estado.value.indisponivel); assertFalse(vm.estado.value.podeEnviar)
    }

    @Test fun `sessao expirada avisa a sessao`() {
        var avisou = false
        val f = object : FonteMensagens by Falsa() {
            override suspend fun conversas(): List<ConversaApp> = throw ErroApi(ErroApi.Tipo.SESSAO_EXPIRADA)
        }
        ConversasViewModel(f) { avisou = true }.atualizar()
        assertTrue(avisou)
    }
}
