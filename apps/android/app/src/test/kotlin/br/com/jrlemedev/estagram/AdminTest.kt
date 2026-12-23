package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.admin.RotulosAdmin
import br.com.jrlemedev.estagram.admin.ValidacaoAdmin
import br.com.jrlemedev.estagram.admin.deAdmin
import br.com.jrlemedev.estagram.notificacoes.DestinoNotificacao
import br.com.jrlemedev.estagram.notificacoes.TextoNotificacao
import br.com.jrlemedev.estagram.rede.AcaoMembroAdmin
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.MembroAdminApp
import br.com.jrlemedev.estagram.rede.NotificacaoApp
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.Sessao
import br.com.jrlemedev.estagram.ui.acoesDisponiveis
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** Administração no app e pedido de troca de senha: formatos, requisições e avisos. O banco decide permissão. */
class AdminTest {
    private lateinit var servidor: MockWebServer
    private val id = "11111111-1111-1111-1111-111111111111"

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria()
        armazem.gravar(Sessao(acesso = "token-acesso", renovacao = "r", expiraEmS = 9_999_999_999L, usuarioId = id))
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun <T> aguardar(bloco: suspend () -> T): T = runBlocking { withTimeout(5_000) { bloco() } }
    private fun ok(corpo: String) = servidor.enqueue(MockResponse().setResponseCode(200).setBody(corpo))

    @Test fun `motivo de 3 a 300 caracteres sem controle`() {
        assertFalse(ValidacaoAdmin.motivoOk("ab")); assertFalse(ValidacaoAdmin.motivoOk("   a  "))
        assertTrue(ValidacaoAdmin.motivoOk("pediu pelo app")); assertTrue(ValidacaoAdmin.motivoOk("x".repeat(300)))
        assertFalse(ValidacaoAdmin.motivoOk("x".repeat(301))); assertFalse(ValidacaoAdmin.motivoOk("ok\u0007bom"))
    }

    @Test fun `email e usuario reservado`() {
        assertTrue(ValidacaoAdmin.emailOk("ana@empresa.com.br")); assertFalse(ValidacaoAdmin.emailOk("ana@"))
        assertFalse(ValidacaoAdmin.emailOk("a b@x.com"))
        assertTrue(ValidacaoAdmin.usuarioReservadoOk("")); assertTrue(ValidacaoAdmin.usuarioReservadoOk("ana.leme"))
        assertFalse(ValidacaoAdmin.usuarioReservadoOk("Ana")); assertFalse(ValidacaoAdmin.usuarioReservadoOk("a"))
    }

    @Test fun `pedido de senha e anonimo, so manda o usuario e nunca falha por limite`() = aguardar {
        ok("")
        api().pedirLiberacaoSenha("ana")
        val r = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/solicitar_troca_senha", r.path)
        assertEquals("chave", r.getHeader("apikey")); assertNull(r.getHeader("Authorization"))
        assertEquals("""{"p_usuario":"ana"}""", r.body.readUtf8())
        // Resposta de erro do servidor (inclusive limite): a tela mostra a mesma mensagem, sem revelar nada.
        servidor.enqueue(MockResponse().setResponseCode(429).setBody("{}"))
        api().pedirLiberacaoSenha("ana")
        servidor.enqueue(MockResponse().setResponseCode(500).setBody("{}"))
        api().pedirLiberacaoSenha("ana")
    }

    @Test fun `liberar troca de senha manda motivo e so aceita codigo de 6 digitos`() = aguardar {
        ok("\"123456\"")
        assertEquals("123456", api().liberarTrocaSenha(id, "  pediu pelo app "))
        val r = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/admin_liberar_troca_senha", r.path)
        assertEquals("Bearer token-acesso", r.getHeader("Authorization"))
        assertEquals("""{"p_perfil":"$id","p_motivo":"pediu pelo app"}""", r.body.readUtf8())
        ok("\"12\"")
        try { api().liberarTrocaSenha(id, "pediu pelo app"); throw AssertionError("deveria falhar") }
        catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `motivo curto ou id errado nem saem do aparelho`() = aguardar {
        for (bloco in listOf<suspend () -> Unit>(
            { api().liberarTrocaSenha(id, "ab") },
            { api().moderarMembro(AcaoMembroAdmin.SUSPENDER, "nao-e-uuid", "motivo valido") },
            { api().definirManutencao(true, "") },
        )) {
            try { bloco(); throw AssertionError("deveria falhar") } catch (_: IllegalArgumentException) { }
        }
        assertEquals(0, servidor.requestCount)
    }

    @Test fun `moderar membro chama a funcao certa de cada acao`() = aguardar {
        for (a in AcaoMembroAdmin.entries) {
            ok("")
            api().moderarMembro(a, id, "motivo valido")
            assertEquals("/rest/v1/rpc/${a.rpc}", servidor.takeRequest().path)
        }
        assertEquals(setOf("admin_suspender", "admin_reativar", "admin_desativar", "admin_anonimizar"), AcaoMembroAdmin.entries.map { it.rpc }.toSet())
    }

    @Test fun `convite devolve so token em formato esperado`() = aguardar {
        ok("""{"id":"$id","token":"AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE","expira_em":"2026-12-25T00:00:00Z"}""")
        assertEquals("AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE", api().criarConvite("Ana@Empresa.com", "Dev", "TI", null))
        val corpo = servidor.takeRequest().body.readUtf8()
        assertTrue(corpo.contains(""""p_email":"ana@empresa.com"""")); assertTrue(corpo.contains(""""p_setor":"TI""""))
        // Convite por link: sem e-mail, o parâmetro nem é enviado (o banco usa o padrão nulo).
        ok("""{"id":"$id","token":"AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE","expira_em":"2026-12-25T00:00:00Z"}""")
        assertEquals("AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdE", api().criarConvite(null, null, null, "ana.reservada"))
        val corpoLink = servidor.takeRequest().body.readUtf8()
        assertFalse(corpoLink.contains("p_email")); assertTrue(corpoLink.contains(""""p_usuario_reservado":"ana.reservada""""))
        ok("""{"token":"curto"}""")
        try { api().reemitirConvite(id); throw AssertionError("deveria falhar") }
        catch (e: ErroApi) { assertEquals(ErroApi.Tipo.RESPOSTA_INVALIDA, e.tipo) }
    }

    @Test fun `auditoria usa leitura paginada e junta o usuario do autor`() = aguardar {
        ok("""[{"id":9,"ator":"$id","acao":"troca_senha_liberada","alvo_tipo":"perfil","alvo_id":"x","motivo":"ok ok","criado_em":"2026-12-18T10:00:00Z"},
              {"id":8,"ator":null,"acao":"manutencao_ativada","criado_em":"2026-12-18T09:00:00Z"}]""")
        ok("""[{"id":"$id","usuario":"junior.leme"}]""")
        val linhas = api().auditoria(antesDoId = 20)
        assertEquals("junior.leme", linhas[0].atorUsuario); assertNull(linhas[1].atorUsuario)
        val r1 = servidor.takeRequest()
        assertEquals("GET", r1.method)
        assertTrue(r1.path!!.startsWith("/rest/v1/log_auditoria?")); assertTrue(r1.path!!.contains("order=id.desc")); assertTrue(r1.path!!.contains("id=lt.20"))
        assertTrue(servidor.takeRequest().path!!.startsWith("/rest/v1/perfil?"))
    }

    @Test fun `sem 2FA o banco recusa e a mensagem e fixa`() = aguardar {
        servidor.enqueue(MockResponse().setResponseCode(403).setBody("""{"message":"sem_permissao detalhe interno"}"""))
        try { api().pedidosSenha(); throw AssertionError("deveria falhar") }
        catch (e: ErroApi) {
            assertEquals(ErroApi.Tipo.SEM_PERMISSAO, e.tipo)
            assertTrue(Mensagens.deAdmin(e).contains("duas etapas"))
            assertFalse(Mensagens.deAdmin(e).contains("detalhe interno"))
        }
        assertEquals("Esse e-mail já tem conta.", Mensagens.deAdmin(ErroApi(ErroApi.Tipo.SERVIDOR, "ja_cadastrado")))
    }

    @Test fun `acoes por situacao seguem a regra da web`() {
        fun m(papel: String, status: String, anon: Boolean = false) =
            MembroAdminApp(id, "ana", "Ana", "a@x.com", papel, status, anon, "2026-01-01T00:00:00Z", "ana")
        assertTrue(acoesDisponiveis(m("admin", "ativo")).isEmpty())
        assertEquals(listOf(null, AcaoMembroAdmin.SUSPENDER, AcaoMembroAdmin.DESATIVAR), acoesDisponiveis(m("membro", "ativo")))
        assertEquals(listOf(AcaoMembroAdmin.REATIVAR, AcaoMembroAdmin.DESATIVAR), acoesDisponiveis(m("membro", "suspenso")))
        assertEquals(listOf(AcaoMembroAdmin.REATIVAR, AcaoMembroAdmin.ANONIMIZAR), acoesDisponiveis(m("membro", "desativado")))
        assertTrue(acoesDisponiveis(m("membro", "desativado", anon = true)).isEmpty())
    }

    @Test fun `rotulo de auditoria desconhecido nunca vira texto solto do servidor`() {
        assertEquals("Liberou a troca de senha", RotulosAdmin.acaoAuditoria("troca_senha_liberada"))
        assertEquals("acao novascript", RotulosAdmin.acaoAuditoria("acao_nova<script>"))
    }

    @Test fun `pedido de senha no sino vira aviso ao admin com destino na administracao`() {
        val n = NotificacaoApp("n", "moderacao", 1, "2026-01-01T00:00:00Z", false, "ana", "Ana", null, null, null, "Pediu a liberação da troca de senha. Abra Administração, Membros.")
        val r = TextoNotificacao.montar(n)
        assertEquals("Ana (@ana) pediu a liberação da troca de senha", r.frase)
        assertEquals(DestinoNotificacao.Administracao("ana"), r.destino)
        // Moderação ao autor de conteúdo removido não tem autor: continua só o texto.
        val m = TextoNotificacao.montar(NotificacaoApp("m", "moderacao", 1, "2026-01-01T00:00:00Z", false, null, null, null, null, null, "Um post seu foi removido."))
        assertEquals("Um post seu foi removido.", m.frase); assertEquals(DestinoNotificacao.Nenhum, m.destino)
    }

    @Test fun `recorte de mensagem denunciada chama so a funcao de admin e limita o texto`() = aguardar {
        val longo = "x".repeat(1500)
        ok("""{"denunciada":7,"retido_ate":"2027-01-17T00:00:00Z","mensagens":[{"id":6,"autor":"bob","criada_em":"2026-12-18T10:00:00Z","texto":"oi"},{"id":7,"autor":"bob","criada_em":"2026-12-18T10:01:00Z","texto":"$longo"},{"id":8,"autor":"ana","criada_em":"2026-12-18T10:02:00Z","texto":null}]}""")
        val r = api().lerRecorteMensagem(id)
        val req = servidor.takeRequest()
        assertTrue(req.path!!.endsWith("/rpc/admin_ver_recorte_mensagem"))
        assertTrue(req.body.readUtf8().contains(id))
        assertEquals(3, r.mensagens.size)
        assertEquals(1000, r.mensagens[1].texto!!.length)
        assertNull(r.mensagens[2].texto)
        assertEquals(7L, r.denunciada)
    }

    @Test fun `recorte so aceita id em formato de uuid e erro de recorte expirado tem frase fixa`() {
        assertTrue(runCatching { aguardar { api().lerRecorteMensagem("../x") } }.isFailure)
        assertEquals("Mensagem", RotulosAdmin.ALVO["mensagem"])
        val m = Mensagens.deAdmin(ErroApi(ErroApi.Tipo.SERVIDOR, "recorte_indisponivel"))
        assertEquals("O recorte não está mais disponível (expirou ou foi apagado).", m)
    }
}
