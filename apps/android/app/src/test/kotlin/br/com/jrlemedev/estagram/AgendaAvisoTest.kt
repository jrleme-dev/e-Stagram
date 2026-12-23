package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.agenda.LogicaAgenda
import br.com.jrlemedev.estagram.agenda.LogicaPermissoes
import br.com.jrlemedev.estagram.agenda.Permissao
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.OrganizadorApp
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Sessao
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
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

/** Ticket 52: aviso da Agenda no feed e permissões da Administração (eventos e Agenda na mesma tela). */
class AgendaAvisoTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val ana = "33333333-3333-4333-8333-333333333333"
    private val bia = "44444444-4444-4444-8444-444444444444"
    private val edicao = "66666666-6666-4666-8666-666666666666"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun json(c: String) = MockResponse().setResponseCode(200).setBody(c)
    private fun corpo(): JsonObject = Json.parseToJsonElement(servidor.takeRequest().body.readUtf8()).jsonObject

    @Test fun `o endereco da edicao so sai com id valido e site https`() {
        assertEquals("https://e-stagram.vercel.app/agenda/$edicao", LogicaAgenda.urlDaEdicao("https://e-stagram.vercel.app/", edicao))
        assertNull(LogicaAgenda.urlDaEdicao("https://e-stagram.vercel.app", "../admin"))
        assertNull(LogicaAgenda.urlDaEdicao("https://e-stagram.vercel.app", "$edicao?x=1"))
        assertNull(LogicaAgenda.urlDaEdicao("http://e-stagram.vercel.app", edicao))
        assertNull(LogicaAgenda.urlDaEdicao("javascript:alert(1)", edicao))
    }

    @Test fun `os textos do aviso`() {
        assertEquals("Nova Agenda Diária", LogicaAgenda.titulo("diaria"))
        assertEquals("Nova Agenda Especial", LogicaAgenda.titulo("especial"))
        assertTrue(LogicaAgenda.texto("diaria", "2026-12-23", "x").startsWith("Foi publicada a Agenda de quarta-feira, 23 de dezembro"))
        assertEquals("Confraternização · quarta-feira, 23 de dezembro", LogicaAgenda.texto("especial", "2026-12-23", "Confraternização"))
        assertEquals("Foi publicada uma nova Agenda.", LogicaAgenda.texto("diaria", "data ruim", "x"))
    }

    @Test fun `o post do feed le o aviso da agenda e ignora o que nao existe`() {
        val j = Json { ignoreUnknownKeys = true }
        val base = """"id":"$edicao","autor_id":"$eu","autor_nome":"A","autor_usuario":"a","texto":"Agenda Diária de 23/12/2026","criado_em":"2026-12-23T12:00:00Z","comentarios":0,"imagens":[]"""
        val com = j.decodeFromString(PostFeed.serializer(), """{$base,"agenda":{"id":"$edicao","tipo":"diaria","data":"2026-12-23","titulo":"Agenda"}}""")
        assertEquals(edicao, com.agenda?.id)
        assertEquals("diaria", com.agenda?.tipo)
        val sem = j.decodeFromString(PostFeed.serializer(), """{$base}""")
        assertNull(sem.agenda)
    }

    @Test fun `junta as duas permissoes por pessoa e ordena por nome sem acento`() {
        val eventos = listOf(OrganizadorApp(ana, "ana", "Ana", "2026-12-01T10:00:00Z"), OrganizadorApp(bia, "bia", "Álvaro", null))
        val agenda = listOf(OrganizadorApp(ana, "ana", "Ana", "2026-12-02T10:00:00Z"))
        val r = LogicaPermissoes.juntar(eventos, agenda)
        assertEquals(listOf(bia, ana), r.map { it.perfilId })
        assertEquals(setOf(Permissao.EVENTOS, Permissao.AGENDA), r[1].desde.keys)
        assertEquals(setOf(Permissao.EVENTOS), r[0].desde.keys)
        assertFalse(r[0].desde.containsKey(Permissao.AGENDA))
        assertTrue(LogicaPermissoes.juntar(emptyList(), emptyList()).isEmpty())
    }

    @Test fun `editores da agenda usam as funcoes do banco`() = runBlocking {
        servidor.enqueue(json("""[{"perfil_id":"$ana","usuario":"ana","nome":"Ana","concedido_em":"2026-12-02T10:00:00Z"},{"perfil_id":"x","usuario":"!!","nome":"Ruim"}]"""))
        val lista = api().listarEditoresAgenda()
        assertEquals("/rest/v1/rpc/agenda_listar_editores", servidor.takeRequest().path)
        assertEquals(listOf(ana), lista.map { it.perfilId })

        servidor.enqueue(json("""[{"id":"$ana","usuario":"ana"}]""")); servidor.enqueue(json("{}"))
        api().concederEditorAgenda("@Ana")
        assertTrue(servidor.takeRequest().path!!.startsWith("/rest/v1/perfil?"))
        assertEquals("/rest/v1/rpc/agenda_conceder_editor", servidor.takeRequest().path.also { })
    }

    @Test fun `conceder e revogar enviam o id da pessoa e recusam entrada invalida`() = runBlocking {
        servidor.enqueue(json("{}"))
        api().revogarEditorAgenda(ana)
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/agenda_revogar_editor", req.path)
        assertEquals(ana, Json.parseToJsonElement(req.body.readUtf8()).jsonObject.getValue("p_perfil").toString().trim('"'))
        try { api().revogarEditorAgenda("1; drop table"); fail("deveria recusar") } catch (_: IllegalArgumentException) { }
        try { api().concederEditorAgenda("a b"); fail("deveria recusar") } catch (_: IllegalArgumentException) { }
        assertEquals(1, servidor.requestCount)
    }

    @Test fun `membro nao encontrado vira o codigo do banco`() = runBlocking {
        servidor.enqueue(json("[]"))
        try { api().concederEditorAgenda("ninguem"); fail("deveria falhar") } catch (e: ErroApi) { assertEquals("perfil_nao_encontrado", e.codigo) }
    }
}
