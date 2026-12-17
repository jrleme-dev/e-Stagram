package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.rede.TipoTicket
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Sessao
import br.com.jrlemedev.estagram.ui.ValidacaoAviso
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

class SocialTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val outro = "44444444-4444-4444-8444-444444444444"
    private val post = "22222222-2222-4222-8222-222222222222"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }

    private fun json(corpo: String) = MockResponse().setResponseCode(200).setBody(corpo)

    @Test fun `quem reagiu envia tipo e id e descarta linhas invalidas`() = runBlocking {
        servidor.enqueue(json("""[
            {"perfil_id":"$outro","usuario":"ana","nome":"Ana","reacao":"coracao","eu":false},
            {"perfil_id":"nao-e-uuid","usuario":"x","nome":"X","reacao":"coracao","eu":false},
            {"perfil_id":"$eu","usuario":"jr","nome":"JR","reacao":"inexistente","eu":true}]"""))
        val r = api().quemReagiu("post", post)
        assertEquals(listOf(outro), r.map { it.perfilId })
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/quem_reagiu", req.path)
        val corpo = req.body.readUtf8()
        assertTrue(corpo.contains("\"p_tipo\":\"post\"") && corpo.contains(post))
    }

    @Test fun `quem reagiu recusa tipo desconhecido sem ir a rede`() = runBlocking {
        try { api().quemReagiu("usuario", post); fail("deveria recusar") } catch (_: IllegalArgumentException) { }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `abrir ticket manda pagina so se for caminho interno simples`() = runBlocking {
        servidor.enqueue(json("\"00000000-0000-4000-8000-000000000000\""))
        servidor.enqueue(json("\"00000000-0000-4000-8000-000000000000\""))
        api().abrirTicket(TipoTicket.BUG, "Titulo ok", "Descricao com mais de dez letras", "/feed")
        api().abrirTicket(TipoTicket.SUGESTAO, "Titulo ok", "Descricao com mais de dez letras", "//evil.example")
        val a = servidor.takeRequest(); val b = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/abrir_ticket", a.path)
        val ca = a.body.readUtf8(); val cb = b.body.readUtf8()
        assertTrue(ca.contains("\"p_tipo\":\"bug\"") && ca.contains("\"p_pagina\":\"/feed\""))
        assertFalse(cb.contains("p_pagina"))
    }

    @Test fun `meus tickets le a lista`() = runBlocking {
        servidor.enqueue(json("""[{"id":"a","tipo":"bug","titulo":"T","status":"aberto","nota_admin":null,"criado_em":"2026-12-16T10:00:00Z"}]"""))
        val l = api().meusTickets()
        assertEquals(1, l.size)
        assertNull(l[0].notaAdmin)
        assertEquals(TipoTicket.BUG, TipoTicket.de(l[0].tipo))
    }

    @Test fun `presencas online filtra ids ruins e devolve em minusculas`() = runBlocking {
        servidor.enqueue(json("""["${outro.uppercase()}","lixo"]"""))
        val r = api().presencasOnline(listOf(outro, "lixo", outro))
        assertEquals(setOf(outro), r)
        val corpo = servidor.takeRequest().body.readUtf8()
        assertEquals(1, Regex(outro).findAll(corpo).count())
        assertFalse(corpo.contains("lixo"))
    }

    @Test fun `presencas online sem ids validos nao vai a rede`() = runBlocking {
        assertTrue(api().presencasOnline(listOf("x")).isEmpty())
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `config de presenca le booleano e grava`() = runBlocking {
        servidor.enqueue(json("false")); servidor.enqueue(json(""))
        val a = api()
        assertFalse(a.minhaConfigPresenca())
        a.definirMostrarPresenca(true)
        servidor.takeRequest()
        assertTrue(servidor.takeRequest().body.readUtf8().contains("\"p_mostrar\":true"))
    }

    @Test fun `validacao do aviso`() {
        assertNotNull(ValidacaoAviso.erro("ab", "descricao longa o bastante"))
        assertNotNull(ValidacaoAviso.erro("Titulo", "curta"))
        assertNotNull(ValidacaoAviso.erro("Titulo", "texto com controle \u0001 invalido"))
        assertNull(ValidacaoAviso.erro("  Titulo   bom ", "descricao longa o bastante"))
        assertEquals("Titulo bom", ValidacaoAviso.titulo("  Titulo   bom "))
        assertEquals("Em análise", ValidacaoAviso.rotuloStatus("em_analise"))
    }

    @Test fun `caminho do avatar so passa no formato esperado`() = runBlocking {
        val bom = "$eu/55555555-5555-4555-8555-555555555555.webp"
        servidor.enqueue(json("""[{"avatar_path":"$bom"}]"""))
        servidor.enqueue(json("""[{"avatar_path":"../../outro/arquivo.webp"}]"""))
        servidor.enqueue(json("""[{"avatar_path":null}]"""))
        val a = api()
        assertEquals(bom, a.caminhoAvatar(outro))
        assertNull(a.caminhoAvatar(outro))
        assertNull(a.caminhoAvatar(outro))
        val req = servidor.takeRequest()
        assertTrue(req.path!!.startsWith("/rest/v1/perfil?"))
        assertTrue(req.path!!.contains("id=eq.$outro"))
    }

    @Test fun `caminho do avatar recusa id que nao e uuid sem ir a rede`() = runBlocking {
        try { api().caminhoAvatar("x' or 1=1"); fail("deveria recusar") } catch (_: Exception) { }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `setor so da lista, ou o valor antigo ja salvo`() {
        val m = br.com.jrlemedev.estagram.configuracoes.ValidacaoPerfil
        assertEquals(listOf("DS", "TI", "SUP", "COM", "DP", "DH", "VEN"), m.SETORES)
        assertNull(m.mensagem("Ana", "ana.s", "", "", "TI"))
        assertNull(m.mensagem("Ana", "ana.s", "", "", ""))
        assertNotNull(m.mensagem("Ana", "ana.s", "", "", "Qualidade"))
        assertNull(m.mensagem("Ana", "ana.s", "", "", "Qualidade", setorAtual = "Qualidade"))
        assertNotNull(m.mensagem("Ana", "ana.s", "", "", "ti"))
    }
}
