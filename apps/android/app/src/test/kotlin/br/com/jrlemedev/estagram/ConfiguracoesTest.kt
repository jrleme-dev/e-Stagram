package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.configuracoes.ConfiguracoesViewModel
import br.com.jrlemedev.estagram.configuracoes.ValidacaoPerfil
import br.com.jrlemedev.estagram.imagem.PerfilImagem
import br.com.jrlemedev.estagram.imagem.ProcessadorImagem
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.FonteConfiguracoes
import br.com.jrlemedev.estagram.rede.ImagemPreparada
import br.com.jrlemedev.estagram.rede.PerfilEditavel
import br.com.jrlemedev.estagram.rede.Silenciado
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
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

class ConfiguracoesTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val antigo = "$eu/22222222-2222-4222-8222-222222222222.webp"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun ok(corpo: String) = servidor.enqueue(MockResponse().setBody(corpo))

    @Test fun `atualizar perfil manda os cinco campos`() = runBlocking {
        ok("null"); api().atualizarPerfil("Ana", "ana.x", "bio", "Dev", "TI")
        val r = servidor.takeRequest(); val b = r.body.readUtf8()
        assertEquals("/rest/v1/rpc/atualizar_perfil", r.path)
        assertTrue(b.contains("\"p_nome\":\"Ana\"") && b.contains("\"p_usuario\":\"ana.x\"") && b.contains("\"p_setor\":\"TI\""))
    }

    @Test fun `definir avatar sobe com nome gerado, define e apaga o antigo`() = runBlocking {
        ok("{}"); ok("\"$antigo\""); ok("[]")
        api().definirAvatar(byteArrayOf(1, 2, 3))
        val sobe = servidor.takeRequest()
        assertTrue(Regex("^/storage/v1/object/avatares/$eu/[0-9a-f-]{36}\\.webp$").matches(sobe.path!!))
        assertEquals("image/webp", sobe.getHeader("Content-Type")); assertEquals("false", sobe.getHeader("x-upsert"))
        assertEquals("/rest/v1/rpc/definir_avatar", servidor.takeRequest().path)
        val apaga = servidor.takeRequest()
        assertEquals("DELETE", apaga.method); assertTrue(apaga.body.readUtf8().contains(antigo))
    }

    @Test fun `avatar recusado pelo banco apaga o arquivo enviado`() = runBlocking {
        ok("{}"); servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"message":"arquivo_invalido"}""")); ok("[]")
        try { api().definirAvatar(byteArrayOf(1)); fail() } catch (e: ErroApi) { assertEquals("arquivo_invalido", e.codigo) }
        servidor.takeRequest(); servidor.takeRequest()
        assertEquals("DELETE", servidor.takeRequest().method)
    }

    @Test fun `baixar avatar valida caminho e balde da url assinada`() = runBlocking {
        try { api().baixarAvatar("../x.webp"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
        assertEquals(0, servidor.requestCount)
        ok("""{"signedURL":"/object/sign/posts/$antigo?token=a"}""")
        try { api().baixarAvatar(antigo); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
        ok("""{"signedURL":"/object/sign/avatares/$antigo?token=a"}"""); servidor.enqueue(MockResponse().setBody("IMG"))
        assertEquals("IMG", String(api().baixarAvatar(antigo)))
    }

    @Test fun `remover avatar apaga o arquivo anterior e desilenciar resolve o id`() = runBlocking {
        ok("\"$antigo\""); ok("[]")
        api().removerAvatar()
        assertEquals("/rest/v1/rpc/remover_avatar", servidor.takeRequest().path); assertEquals("DELETE", servidor.takeRequest().method)
        ok("""[{"id":"$eu"}]"""); ok("null")
        api().desilenciar("ana")
        servidor.takeRequest(); assertEquals("/rest/v1/rpc/desilenciar_instants", servidor.takeRequest().path)
        try { api().desilenciar("a&b"); fail() } catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `perfil de avatar e webp pequeno`() {
        assertFalse(PerfilImagem.AVATAR.jpeg); assertEquals(512, PerfilImagem.AVATAR.ladoMaximo); assertTrue(PerfilImagem.AVATAR.bytesMaximos < 204_800)
    }

    @Test fun `validacao do perfil espelha as regras do banco`() {
        assertNull(ValidacaoPerfil.mensagem("Ana", "ana.x", "", "", ""))
        assertNotNull(ValidacaoPerfil.mensagem("", "ana.x", "", "", ""))
        assertNotNull(ValidacaoPerfil.mensagem("Ana", "A", "", "", ""))
        assertNotNull(ValidacaoPerfil.mensagem("Ana", "ana..x", "", "", ""))
        assertNotNull(ValidacaoPerfil.mensagem("Ana", "ana", "x".repeat(161), "", ""))
        assertNotNull(ValidacaoPerfil.mensagem("Ana", "ana", "", "x".repeat(61), ""))
        assertNotNull(ValidacaoPerfil.mensagem("Ana", "ana", "ok\u0007", "", ""))
    }

    private class Fonte : FonteConfiguracoes {
        var perfil = PerfilEditavel("u", "ana", "Ana", avatarPath = null)
        var erro: ErroApi? = null; var definiu = 0; var removeu = 0
        var sil = mutableListOf(Silenciado("bob", "Bob"))
        override suspend fun meuPerfilEditavel() = perfil
        override suspend fun atualizarPerfil(nome: String, usuario: String, bio: String, cargo: String, setor: String) { erro?.let { throw it }; perfil = perfil.copy(nome = nome, usuario = usuario) }
        override suspend fun definirAvatar(webp: ByteArray) { erro?.let { throw it }; definiu++; perfil = perfil.copy(avatarPath = "u/x.webp") }
        override suspend fun removerAvatar() { removeu++ }
        override suspend fun baixarAvatar(caminho: String) = byteArrayOf(1)
        override suspend fun silenciados() = sil.toList()
        override suspend fun desilenciar(usuario: String) { sil.removeAll { it.usuario == usuario } }
    }
    private class Proc(var r: ImagemPreparada? = ImagemPreparada(byteArrayOf(1), 1, 1)) : ProcessadorImagem { override suspend fun preparar(origem: String) = r }

    @Test fun `salvar valida, atualiza e avisa a sessao`() {
        val f = Fonte(); var novo: Pair<String, String>? = null
        val m = ConfiguracoesViewModel(f, Proc(), { n, u -> novo = n to u }, {})
        assertEquals(1, m.estado.value.silenciados.size)
        m.salvar("", "ana", "", "", ""); assertNull(novo); assertNotNull(m.estado.value.aviso)
        m.salvar(" Ana Maria ", " Ana.M ", "", "", "")
        assertEquals("Ana Maria" to "ana.m", novo); assertEquals("Perfil atualizado.", m.estado.value.aviso); assertFalse(m.estado.value.salvando)
    }

    @Test fun `erro do banco vira mensagem fixa`() {
        val f = Fonte().apply { erro = ErroApi(ErroApi.Tipo.SERVIDOR, "usuario_troca_recente") }
        val m = ConfiguracoesViewModel(f, Proc(), { _, _ -> fail() }, {})
        m.salvar("Ana", "ana2", "", "", "")
        assertEquals("O usuário só pode ser trocado uma vez a cada 30 dias.", m.estado.value.aviso)
    }

    @Test fun `trocar e remover foto, e deixar de silenciar`() {
        val f = Fonte(); val p = Proc(); val m = ConfiguracoesViewModel(f, p, { _, _ -> }, {})
        p.r = null; m.trocarFoto("content://x"); assertEquals(0, f.definiu); assertEquals("Imagem inválida. Use JPEG, PNG ou WebP.", m.estado.value.aviso)
        p.r = ImagemPreparada(byteArrayOf(1), 1, 1); m.trocarFoto("content://x")
        assertEquals(1, f.definiu); assertNotNull(m.estado.value.foto)
        m.removerFoto(); assertEquals(1, f.removeu); assertNull(m.estado.value.foto)
        m.desilenciar("bob"); assertTrue(m.estado.value.silenciados.isEmpty())
    }
}
