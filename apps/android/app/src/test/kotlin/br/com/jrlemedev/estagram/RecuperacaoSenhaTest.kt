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
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

/** Recuperação de senha sem e-mail: o admin libera um código de 6 dígitos e o membro troca a senha. */
@OptIn(ExperimentalCoroutinesApi::class)
class RecuperacaoSenhaTest {
    private lateinit var servidor: MockWebServer
    private lateinit var armazem: ArmazemEmMemoria

    @Before fun abrir() { servidor = MockWebServer().also { it.start() }; armazem = ArmazemEmMemoria(); Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { servidor.shutdown(); Dispatchers.resetMain() }

    private fun api() = SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    private fun <T> aguardar(bloco: suspend () -> T): T = runBlocking { withTimeout(5_000) { bloco() } }
    private fun esperar(vm: SessaoViewModel, cond: (EstadoSessao) -> Boolean) = aguardar { vm.estado.first(cond) }

    @Test fun `envia usuario codigo e senha a funcao e nada fica salvo`() = aguardar {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("""{"ok":true}"""))
        api().redefinirSenhaComCodigo("ana", "123456", "senha-nova-1")
        val req = servidor.takeRequest()
        assertEquals("POST", req.method)
        assertEquals("/functions/v1/redefinir-senha", req.path)
        assertEquals("chave", req.getHeader("apikey"))
        assertNull(req.getHeader("Authorization"))
        assertEquals("""{"usuario":"ana","codigo":"123456","senha":"senha-nova-1"}""", req.body.readUtf8())
        assertNull(armazem.ler())
    }

    @Test fun `codigo errado vira CODIGO_INVALIDO e limite vira LIMITE`() = aguardar {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"message":"codigo_invalido"}"""))
        try { api().redefinirSenhaComCodigo("ana", "000000", "senha-nova-1"); throw AssertionError("deveria falhar") }
        catch (e: ErroApi) { assertEquals(ErroApi.Tipo.CODIGO_INVALIDO, e.tipo) }
        servidor.enqueue(MockResponse().setResponseCode(429).setBody("{}"))
        try { api().redefinirSenhaComCodigo("ana", "000000", "senha-nova-1"); throw AssertionError("deveria falhar") }
        catch (e: ErroApi) { assertEquals(ErroApi.Tipo.LIMITE, e.tipo) }
    }

    @Test fun `fluxo completo volta ao login com aviso`() {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("""{"ok":true}"""))
        val vm = SessaoViewModel(api())
        vm.abrirRecuperacao()
        vm.redefinirSenha(" @Ana ", "123 456", "senha-longa-1", "senha-longa-1")
        val fim = esperar(vm) { it is EstadoSessao.Deslogado } as EstadoSessao.Deslogado
        assertEquals(Mensagens.SENHA_ALTERADA, fim.aviso)
        assertEquals("""{"usuario":"ana","codigo":"123456","senha":"senha-longa-1"}""", servidor.takeRequest().body.readUtf8())
    }

    @Test fun `codigo errado mostra mensagem unica e deixa tentar de novo`() {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"message":"codigo_invalido"}"""))
        val vm = SessaoViewModel(api())
        vm.abrirRecuperacao()
        vm.redefinirSenha("ana", "000000", "senha-longa-1", "senha-longa-1")
        val e = esperar(vm) { it is EstadoSessao.RecuperarSenha && !it.ocupado && it.erro != null } as EstadoSessao.RecuperarSenha
        assertEquals(Mensagens.RECUPERACAO_CODIGO, e.erro)
    }

    @Test fun `senha fraca do servidor vira mensagem fixa`() {
        servidor.enqueue(MockResponse().setResponseCode(422).setBody("""{"message":"senha_fraca"}"""))
        val vm = SessaoViewModel(api())
        vm.abrirRecuperacao()
        vm.redefinirSenha("ana", "123456", "12345678", "12345678")
        val e = esperar(vm) { it is EstadoSessao.RecuperarSenha && !it.ocupado && it.erro != null } as EstadoSessao.RecuperarSenha
        assertEquals(Mensagens.SENHA_FRACA, e.erro)
    }

    @Test fun `dados fora do formato nao chegam a rede`() {
        val vm = SessaoViewModel(api())
        vm.abrirRecuperacao()
        vm.redefinirSenha("a", "123456", "senha-longa-1", "senha-longa-1")
        assertEquals(Mensagens.RECUPERACAO_USUARIO, (vm.estado.value as EstadoSessao.RecuperarSenha).erro)
        vm.redefinirSenha("ana", "12ab", "senha-longa-1", "senha-longa-1")
        assertEquals(Mensagens.RECUPERACAO_CODIGO_FORMATO, (vm.estado.value as EstadoSessao.RecuperarSenha).erro)
        vm.redefinirSenha("ana", "123456", "curta", "curta")
        assertEquals(Mensagens.SENHA_CURTA, (vm.estado.value as EstadoSessao.RecuperarSenha).erro)
        vm.redefinirSenha("ana", "123456", "senha-longa-1", "senha-longa-2")
        assertEquals(Mensagens.SENHAS_DIFERENTES, (vm.estado.value as EstadoSessao.RecuperarSenha).erro)
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `pedir liberacao mostra a mesma mensagem e nao revela nada`() {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody(""))
        val vm = SessaoViewModel(api())
        vm.abrirRecuperacao()
        vm.pedirLiberacao(" @Ana ")
        val e = esperar(vm) { it is EstadoSessao.RecuperarSenha && it.pedidoEnviado } as EstadoSessao.RecuperarSenha
        assertEquals("ana", e.usuario)
        assertEquals("""{"p_usuario":"ana"}""", servidor.takeRequest().body.readUtf8())
        servidor.enqueue(MockResponse().setResponseCode(429).setBody("{}"))
        vm.pedirLiberacao("ana")
        esperar(vm) { it is EstadoSessao.RecuperarSenha && it.pedidoEnviado && !it.ocupado }
    }

    @Test fun `pedir liberacao com usuario invalido nao chega a rede`() {
        val vm = SessaoViewModel(api())
        vm.abrirRecuperacao()
        vm.pedirLiberacao("a")
        assertEquals(Mensagens.RECUPERACAO_USUARIO, (vm.estado.value as EstadoSessao.RecuperarSenha).erro)
        assertEquals(0, servidor.requestCount)
    }
}
