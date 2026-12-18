package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.EstadoSessao
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.SessaoViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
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

/** Recuperação de senha por código de 6 dígitos no e-mail: confirmar o código e gravar a senha nova. */
@OptIn(ExperimentalCoroutinesApi::class)
class RecuperacaoSenhaTest {
    private lateinit var servidor: MockWebServer
    private val usuario = "11111111-1111-4111-8111-111111111111"
    private val fator = "22222222-2222-4222-8222-222222222222"
    private lateinit var armazem: ArmazemEmMemoria

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; armazem = ArmazemEmMemoria(); Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api() = SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    private fun <T> aguardar(bloco: suspend () -> T): T = runBlocking { withTimeout(5_000) { bloco() } }
    private fun esperar(vm: SessaoViewModel, cond: (EstadoSessao) -> Boolean) = aguardar { vm.estado.first(cond) }

    private fun tokenJson(comFator: Boolean) = """{"access_token":"ACESSO","refresh_token":"R","expires_in":3600,"user":{"id":"$usuario"""" +
        (if (comFator) ""","factors":[{"id":"$fator","factor_type":"totp","status":"verified"}]""" else "") + "}}"

    @Test fun `confirmar codigo manda email e codigo e nao guarda sessao`() = aguardar {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody(tokenJson(false)))
        val r = api().confirmarCodigoRecuperacao("a@b.co", "123456")
        val req = servidor.takeRequest()
        assertEquals("/auth/v1/verify", req.path)
        assertEquals("""{"type":"recovery","email":"a@b.co","token":"123456"}""", req.body.readUtf8())
        assertNull(r.fatorId)
        assertNull(armazem.ler())
    }

    @Test fun `conta com 2fa devolve o fator`() = aguardar {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody(tokenJson(true)))
        assertEquals(fator, api().confirmarCodigoRecuperacao("a@b.co", "123456").fatorId)
    }

    @Test fun `codigo errado ou vencido vira CODIGO_INVALIDO`() = aguardar {
        for (codigo in listOf(400, 403, 422)) {
            servidor.enqueue(MockResponse().setResponseCode(codigo).setBody("{}"))
            try { api().confirmarCodigoRecuperacao("a@b.co", "000000"); throw AssertionError("deveria falhar") }
            catch (e: ErroApi) { assertEquals(ErroApi.Tipo.CODIGO_INVALIDO, e.tipo) }
        }
    }

    @Test fun `trocar senha usa a sessao de recuperacao e encerra todas as sessoes`() = aguardar {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}"))
        servidor.enqueue(MockResponse().setResponseCode(204))
        val sessao = br.com.jrlemedev.estagram.sessao.Sessao("ACESSO", "R", 1_003_600L, usuario)
        api().trocarSenhaRecuperada(sessao, "senha-nova-123")
        val put = servidor.takeRequest()
        assertEquals("PUT", put.method); assertEquals("/auth/v1/user", put.path)
        assertEquals("Bearer ACESSO", put.getHeader("Authorization"))
        assertEquals("""{"password":"senha-nova-123"}""", put.body.readUtf8())
        val saida = servidor.takeRequest()
        assertEquals("/auth/v1/logout?scope=global", saida.path)
        assertNull(armazem.ler())
    }

    @Test fun `senha fraca do servidor vira mensagem fixa`() {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}")) // recover
        servidor.enqueue(MockResponse().setResponseCode(200).setBody(tokenJson(false))) // verify
        servidor.enqueue(MockResponse().setResponseCode(422).setBody("""{"error_code":"weak_password","msg":"detalhe interno"}"""))
        val vm = SessaoViewModel(api())
        vm.pedirRecuperacao("ana@exemplo.com")
        esperar(vm) { it is EstadoSessao.RecuperarSenha && it.enviado }
        vm.confirmarCodigoRecuperacao("123456")
        esperar(vm) { it is EstadoSessao.NovaSenha }
        vm.alterarSenha("senha-longa-1", "senha-longa-1")
        val e = esperar(vm) { it is EstadoSessao.NovaSenha && !it.ocupado && it.erro != null } as EstadoSessao.NovaSenha
        assertEquals(Mensagens.SENHA_FRACA, e.erro)
    }

    @Test fun `fluxo completo volta ao login com aviso`() {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}")) // recover
        servidor.enqueue(MockResponse().setResponseCode(200).setBody(tokenJson(false))) // verify
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}")) // PUT user
        servidor.enqueue(MockResponse().setResponseCode(204)) // logout global
        val vm = SessaoViewModel(api())
        vm.pedirRecuperacao("ana@exemplo.com")
        esperar(vm) { it is EstadoSessao.RecuperarSenha && it.enviado }
        vm.confirmarCodigoRecuperacao("123 456")
        val nova = esperar(vm) { it is EstadoSessao.NovaSenha } as EstadoSessao.NovaSenha
        assertNull(nova.fatorId)
        vm.alterarSenha("senha-longa-1", "senha-longa-1")
        val fim = esperar(vm) { it is EstadoSessao.Deslogado } as EstadoSessao.Deslogado
        assertEquals(Mensagens.SENHA_ALTERADA, fim.aviso)
        assertNull(armazem.ler())
    }

    @Test fun `codigo fora do formato e senhas invalidas nao chegam a rede`() {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}"))
        val vm = SessaoViewModel(api())
        vm.pedirRecuperacao("ana@exemplo.com")
        esperar(vm) { it is EstadoSessao.RecuperarSenha && it.enviado }
        val antes = servidor.requestCount
        vm.confirmarCodigoRecuperacao("12ab")
        assertEquals(Mensagens.RECUPERACAO_CODIGO_FORMATO, (vm.estado.value as EstadoSessao.RecuperarSenha).erro)
        assertEquals(antes, servidor.requestCount)
    }

    @Test fun `senha curta ou diferente e recusada no app e o servidor decide o resto`() {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}"))
        servidor.enqueue(MockResponse().setResponseCode(200).setBody(tokenJson(false)))
        val vm = SessaoViewModel(api())
        vm.pedirRecuperacao("ana@exemplo.com")
        esperar(vm) { it is EstadoSessao.RecuperarSenha && it.enviado }
        vm.confirmarCodigoRecuperacao("123456")
        esperar(vm) { it is EstadoSessao.NovaSenha }
        val antes = servidor.requestCount
        vm.alterarSenha("curta", "curta")
        assertEquals(Mensagens.SENHA_CURTA, (vm.estado.value as EstadoSessao.NovaSenha).erro)
        vm.alterarSenha("senha-longa-1", "senha-longa-2")
        assertEquals(Mensagens.SENHAS_DIFERENTES, (vm.estado.value as EstadoSessao.NovaSenha).erro)
        assertEquals(antes, servidor.requestCount)
    }
}
