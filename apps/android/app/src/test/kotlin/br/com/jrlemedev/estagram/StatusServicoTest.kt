package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.rede.StatusServico
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StatusServicoTest {
    private val servidor = MockWebServer().also { it.start() }
    private fun st() = StatusServico(servidor.url("/api/status").toString())
    @After fun fim() = servidor.shutdown()

    @Test fun `503 com manutencao verdadeira liga a tela`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(503).setBody("{\"manutencao\":true}"))
        assertTrue(st().emManutencao())
    }

    @Test fun `200 normal nao liga a tela`() = runBlocking {
        servidor.enqueue(MockResponse().setBody("{\"manutencao\":false}"))
        assertFalse(st().emManutencao())
    }

    @Test fun `503 qualquer sem o marcador nao liga a tela`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(503).setBody("<html>erro do provedor</html>"))
        assertFalse(st().emManutencao())
    }

    @Test fun `falha de rede nao liga a tela`() = runBlocking {
        servidor.shutdown()
        assertFalse(st().emManutencao())
    }
}
