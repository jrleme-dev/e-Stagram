package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.eventos.CamposEvento
import br.com.jrlemedev.estagram.eventos.LogicaEventos
import br.com.jrlemedev.estagram.eventos.ResultadoFormEvento
import br.com.jrlemedev.estagram.eventos.SituacaoEvento
import br.com.jrlemedev.estagram.eventos.TextosEvento
import br.com.jrlemedev.estagram.eventos.deEvento
import br.com.jrlemedev.estagram.rede.AbaEventos
import br.com.jrlemedev.estagram.rede.DadosEvento
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.ImagemParaPublicar
import br.com.jrlemedev.estagram.rede.ImagemPreparada
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.SupabaseApi
import br.com.jrlemedev.estagram.sessao.ArmazemEmMemoria
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.Sessao
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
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
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime

class EventosTest {
    private lateinit var servidor: MockWebServer
    private val eu = "11111111-1111-4111-8111-111111111111"
    private val ev = "55555555-5555-4555-8555-555555555555"
    private val post = "22222222-2222-4222-8222-222222222222"
    private val agora = Instant.parse("2026-12-22T20:00:00Z") // 17:00 em Brasília

    @Before fun abrir() { servidor = MockWebServer().also { it.start() } }
    @After fun fechar() { servidor.shutdown() }

    private fun api(): SupabaseApi {
        val armazem = ArmazemEmMemoria().also { it.gravar(Sessao("ACESSO", "R", 1_003_600L, eu)) }
        return SupabaseApi(servidor.url("/").toString(), "chave", OkHttpClient(), armazem, agoraS = { 1_000_000L }, permitirHttpEmTeste = true)
    }
    private fun json(c: String) = MockResponse().setResponseCode(200).setBody(c)
    private fun corpo(): JsonObject = Json.parseToJsonElement(servidor.takeRequest().body.readUtf8()).jsonObject

    private val dadosOk = DadosEvento("Casual Day", "", "2026-12-23T03:00:00Z", null, true, "Sede", null)
    private fun imagem() = ImagemParaPublicar(ImagemPreparada(byteArrayOf(1, 2, 3), 800, 600), "capa")

    private fun campos(
        titulo: String = "Confraternização", diaInteiro: Boolean = false,
        dataInicio: LocalDate? = LocalDate.of(2026, 12, 24), horaInicio: LocalTime? = LocalTime.of(14, 0),
        dataFim: LocalDate? = null, horaFim: LocalTime? = null, local: String = "Auditório", link: String = "", descricao: String = "",
    ) = CamposEvento(titulo, descricao, diaInteiro, dataInicio, horaInicio, dataFim, horaFim, local, link)

    private fun pronto(c: CamposEvento) = (LogicaEventos.validar(c, agora) as ResultadoFormEvento.Pronto).dados
    private fun erros(c: CamposEvento) = (LogicaEventos.validar(c, agora) as ResultadoFormEvento.Invalido).erros

    // --- Formulário ---

    @Test fun `data e hora sao lidas no horario de Brasilia`() {
        val d = pronto(campos())
        assertEquals("2026-12-24T17:00:00Z", d.inicio)
        assertNull(d.fim)
        assertFalse(d.diaInteiro)
    }

    @Test fun `dia inteiro ignora a hora e aceita data final`() {
        val d = pronto(campos(diaInteiro = true, horaInicio = null, dataFim = LocalDate.of(2026, 12, 26)))
        assertEquals("2026-12-24T03:00:00Z", d.inicio)
        assertEquals("2026-12-26T03:00:00Z", d.fim)
        assertTrue(d.diaInteiro)
    }

    @Test fun `sem data final o termino vale para o mesmo dia`() {
        val d = pronto(campos(horaFim = LocalTime.of(17, 30)))
        assertEquals("2026-12-24T20:30:00Z", d.fim)
    }

    @Test fun `termino antes do inicio e recusado`() {
        assertNotNull(erros(campos(horaFim = LocalTime.of(13, 0))).fim)
        assertNotNull(erros(campos(diaInteiro = true, dataFim = LocalDate.of(2026, 12, 20))).fim)
    }

    @Test fun `evento ja terminado ou muito distante e recusado`() {
        assertNotNull(erros(campos(dataInicio = LocalDate.of(2026, 12, 20))).inicio)
        assertNotNull(erros(campos(dataInicio = LocalDate.of(2029, 1, 1))).inicio)
        // Dia inteiro de hoje ainda vale: só termina à meia-noite.
        assertTrue(LogicaEventos.validar(campos(diaInteiro = true, horaInicio = null, dataInicio = LocalDate.of(2026, 12, 22)), agora) is ResultadoFormEvento.Pronto)
    }

    @Test fun `duracao maxima e de 30 dias`() {
        assertNotNull(erros(campos(dataFim = LocalDate.of(2027, 2, 10), horaFim = LocalTime.of(10, 0))).fim)
    }

    @Test fun `sem data ou hora de inicio pede para escolher`() {
        assertNotNull(erros(campos(dataInicio = null)).inicio)
        assertNotNull(erros(campos(horaInicio = null)).inicio)
    }

    @Test fun `titulo local descricao e link seguem as regras`() {
        assertNotNull(erros(campos(titulo = "ab")).titulo)
        assertNotNull(erros(campos(titulo = "x".repeat(121))).titulo)
        assertNotNull(erros(campos(titulo = "linha1\nlinha2")).titulo)
        assertNull(runCatching { erros(campos(titulo = "x".repeat(120))) }.getOrNull()?.titulo)
        assertNotNull(erros(campos(local = "a")).local)
        assertNotNull(erros(campos(descricao = "x".repeat(2001))).descricao)
        assertNotNull(erros(campos(descricao = "a\u0001b")).descricao)
        assertNotNull(erros(campos(titulo = "Evento\u202Eabc")).titulo) // controle de direção de texto
    }

    @Test fun `link so aceita https sem usuario nem espaco`() {
        assertEquals("https://meet.exemplo.com/sala?x=1", LogicaEventos.linkSeguro("https://meet.exemplo.com/sala?x=1"))
        assertNull(LogicaEventos.linkSeguro("http://exemplo.com"))
        assertNull(LogicaEventos.linkSeguro("javascript:alert(1)"))
        assertNull(LogicaEventos.linkSeguro("https://usuario@exemplo.com"))
        assertNull(LogicaEventos.linkSeguro("https://exemplo.com/a b"))
        assertNull(LogicaEventos.linkSeguro("https://" + "a".repeat(300)))
        assertNotNull(erros(campos(link = "http://exemplo.com")).link)
        assertEquals("https://exemplo.com", pronto(campos(link = " https://exemplo.com ")).link)
    }

    // --- Campos digitados ---

    @Test fun `mascaras de data e hora`() {
        assertEquals("23/12/2026", LogicaEventos.mascaraData("23122026"))
        assertEquals("23/1", LogicaEventos.mascaraData("231"))
        assertEquals("23/12/2026", LogicaEventos.mascaraData("23/12/2026999"))
        assertEquals("14:30", LogicaEventos.mascaraHora("1430"))
        assertEquals("14", LogicaEventos.mascaraHora("14"))
        assertEquals("14:3", LogicaEventos.mascaraHora("143"))
    }

    @Test fun `ler data e hora recusa formato e dia inexistente`() {
        assertEquals(LocalDate.of(2026, 12, 23), LogicaEventos.lerData("23/12/2026"))
        assertNull(LogicaEventos.lerData("31/02/2026"))
        assertNull(LogicaEventos.lerData("23/12/26"))
        assertNull(LogicaEventos.lerData(""))
        assertEquals(LocalTime.of(9, 5), LogicaEventos.lerHora("09:05"))
        assertNull(LogicaEventos.lerHora("24:00"))
        assertNull(LogicaEventos.lerHora("9:5"))
    }

    @Test fun `validar textos aponta campo preenchido fora do formato`() {
        val ok = TextosEvento("Confraternização", "", false, "24/12/2026", "14:00", "", "", "Auditório", "")
        assertTrue(LogicaEventos.validarTextos(ok, agora) is ResultadoFormEvento.Pronto)
        val r = LogicaEventos.validarTextos(ok.copy(dataInicio = "31/02/2026"), agora) as ResultadoFormEvento.Invalido
        assertNotNull(r.erros.inicio)
        val f = LogicaEventos.validarTextos(ok.copy(horaFim = "99:99"), agora) as ResultadoFormEvento.Invalido
        assertNotNull(f.erros.fim)
        // Dia inteiro ignora a hora digitada, mesmo errada.
        assertTrue(LogicaEventos.validarTextos(ok.copy(diaInteiro = true, horaInicio = "xx"), agora) is ResultadoFormEvento.Pronto)
    }

    @Test fun `partes do instante para editar`() {
        assertEquals(LocalDate.of(2026, 12, 24) to LocalTime.of(14, 0), LogicaEventos.partesDe("2026-12-24T17:00:00Z"))
    }

    @Test fun `agrupa a lista por mes`() {
        val g = LogicaEventos.agruparPorMes(listOf("2026-12-23T12:00:00Z", "2026-12-30T12:00:00Z", "2027-01-05T12:00:00Z")) { it }
        assertEquals(listOf("Dezembro de 2026", "Janeiro de 2027"), g.map { it.first })
        assertEquals(listOf(2, 1), g.map { it.second.size })
    }

    // --- Rótulos ---

    @Test fun `rotulos de quando`() {
        assertEquals("Quarta-feira, 23/12/2026 · Dia inteiro", LogicaEventos.rotuloQuando("2026-12-23T03:00:00Z", null, true))
        assertEquals("Quinta-feira, 24/12/2026 · 14:00", LogicaEventos.rotuloQuando("2026-12-24T17:00:00Z", null, false))
        assertEquals("Quinta-feira, 24/12/2026 · 14:00 – 17:30", LogicaEventos.rotuloQuando("2026-12-24T17:00:00Z", "2026-12-24T20:30:00Z", false))
        assertEquals("Quinta-feira, 24/12/2026 a 26/12/2026 · Dia inteiro",
            LogicaEventos.rotuloQuando("2026-12-24T03:00:00Z", "2026-12-26T03:00:00Z", true))
        assertEquals("24/12/2026 14:00 – 25/12/2026 09:00", LogicaEventos.rotuloQuando("2026-12-24T17:00:00Z", "2026-12-25T12:00:00Z", false, comSemana = false))
        assertEquals("", LogicaEventos.rotuloQuando("lixo", null, false))
    }

    @Test fun `dia e mes do cartao`() {
        // 03:00 UTC ainda é o dia 23 em Brasília (00:00).
        assertEquals("23", LogicaEventos.diaDoMes("2026-12-23T03:00:00Z"))
        assertEquals("DEZ", LogicaEventos.mesCurto("2026-12-23T03:00:00Z"))
    }

    @Test fun `rotulo do horario do lembrete`() {
        assertEquals("terça-feira, 22/12 às 17:00", LogicaEventos.rotuloInstante("2026-12-22T20:00:00Z"))
    }

    @Test fun `situacao do evento`() {
        val i = "2026-12-22T21:00:00Z"
        val f = "2026-12-22T23:00:00Z"
        assertEquals(SituacaoEvento.PROXIMO, LogicaEventos.situacao("ativo", i, f, agora))
        assertEquals(SituacaoEvento.ANDAMENTO, LogicaEventos.situacao("ativo", i, f, Instant.parse("2026-12-22T22:00:00Z")))
        assertEquals(SituacaoEvento.ENCERRADO, LogicaEventos.situacao("ativo", i, f, Instant.parse("2026-12-22T23:00:00Z")))
        assertEquals(SituacaoEvento.CANCELADO, LogicaEventos.situacao("cancelado", i, f, agora))
        assertEquals(SituacaoEvento.ENCERRADO, LogicaEventos.situacao("ativo", "lixo", f, agora))
    }

    @Test fun `opcao de lembrete so liga antes do horario dela`() {
        assertTrue(LogicaEventos.opcaoDisponivel("2026-12-22T20:00:01Z", agora))
        assertFalse(LogicaEventos.opcaoDisponivel("2026-12-22T20:00:00Z", agora))
        assertFalse(LogicaEventos.opcaoDisponivel(null, agora))
        assertFalse(LogicaEventos.opcaoDisponivel("lixo", agora))
    }

    @Test fun `intervalo para o calendario do aparelho`() {
        val (i, f) = LogicaEventos.intervaloParaCalendario("2026-12-24T17:00:00Z", null, false)
        assertEquals(3_600_000L, f - i) // sem fim: 1 hora
        val (a, b) = LogicaEventos.intervaloParaCalendario("2026-12-23T03:00:00Z", null, true)
        assertEquals(Instant.parse("2026-12-23T00:00:00Z").toEpochMilli(), a) // dia inteiro: meia-noite UTC do dia local
        assertEquals(Instant.parse("2026-12-24T00:00:00Z").toEpochMilli(), b)
        val (_, c) = LogicaEventos.intervaloParaCalendario("2026-12-23T03:00:00Z", "2026-12-25T03:00:00Z", true)
        assertEquals(Instant.parse("2026-12-26T00:00:00Z").toEpochMilli(), c)
    }

    @Test fun `mensagens de erro de evento sao fixas`() {
        assertEquals("Este evento foi cancelado.", Mensagens.deEvento(ErroApi(ErroApi.Tipo.SERVIDOR, "evento_cancelado")))
        assertTrue(Mensagens.deEvento(ErroApi(ErroApi.Tipo.SERVIDOR, "codigo_desconhecido_com_detalhe_interno")).isNotBlank())
        assertEquals(Mensagens.GENERICO, Mensagens.deEvento(ErroApi(ErroApi.Tipo.SERVIDOR, null)))
    }

    // --- Modelos ---

    @Test fun `post do feed com evento e lido e sem evento continua nulo`() {
        val j = Json { ignoreUnknownKeys = true; explicitNulls = false }
        val base = """"id":"$post","texto":"","criado_em":"2026-12-22T19:00:00Z","autor_id":"$eu","autor_usuario":"a","autor_nome":"A","imagens":[],"eh_meu":false,"curtidas":0,"comentarios":0,"eu_curti":false"""
        val com = j.decodeFromString(PostFeed.serializer(), """{$base,"evento":{"id":"$ev","titulo":"Casual Day","inicio":"2026-12-23T03:00:00Z","fim":null,"termina_em":"2026-12-24T03:00:00Z","dia_inteiro":true,"local":"Sede","estado":"ativo","trecho":"abc","instante_vespera":"2026-12-22T20:00:00Z","instante_no_dia":"2026-12-23T11:00:00Z","meu_lembrete":{"vespera":true,"no_dia":false}}}""")
        assertEquals("Casual Day", com.evento?.titulo)
        assertTrue(com.evento?.meuLembrete?.vespera == true)
        assertNull(j.decodeFromString(PostFeed.serializer(), "{$base}").evento)
    }

    // --- API ---

    @Test fun `listar eventos manda a aba e descarta linhas malformadas`() = runBlocking {
        servidor.enqueue(json("""[{"id":"$ev","titulo":"A","inicio":"2026-12-23T03:00:00Z","termina_em":"2026-12-24T03:00:00Z","dia_inteiro":true,"local":"Sede","estado":"ativo","vespera":true,"no_dia":false},
            {"id":"nao-uuid","titulo":"B","inicio":"2026-12-23T03:00:00Z","termina_em":"2026-12-24T03:00:00Z","local":"x"},
            {"id":"$post","titulo":"C","inicio":"amanha","termina_em":"2026-12-24T03:00:00Z","local":"x"}]"""))
        val r = api().listarEventos(AbaEventos.PASSADOS)
        assertEquals(listOf(ev), r.map { it.id })
        assertTrue(r.single().lembrete.vespera)
        val req = servidor.takeRequest()
        assertEquals("/rest/v1/rpc/evento_listar", req.path)
        assertTrue(req.body.readUtf8().contains("\"p_aba\":\"passados\""))
    }

    @Test fun `obter evento descarta link que nao seja https e recusa id invalido sem ir a rede`() = runBlocking {
        try { api().obterEvento("lixo"); fail("deveria recusar") } catch (_: ErroApi) { }
        assertEquals(0, servidor.requestCount)
        servidor.enqueue(json("""{"id":"$ev","titulo":"A","descricao":"d","inicio":"2026-12-23T03:00:00Z","termina_em":"2026-12-24T03:00:00Z","dia_inteiro":true,"local":"Sede","link":"javascript:alert(1)","estado":"ativo","total_lembretes":3,"pode_gerir":true}"""))
        val e = api().obterEvento(ev)
        assertNull(e.link)
        assertTrue(e.podeGerir)
        assertEquals(3, e.totalLembretes)
    }

    @Test fun `lembrar manda as duas opcoes`() = runBlocking {
        servidor.enqueue(json("""{"vespera":true,"no_dia":false,"total":4}"""))
        val r = api().lembrarEvento(ev, vespera = true, noDia = false)
        assertTrue(r.vespera && !r.noDia)
        val c = corpo()
        assertEquals("\"$ev\"", c.getValue("p_evento").toString())
        assertEquals("true", c.getValue("p_vespera").toString())
        assertEquals("false", c.getValue("p_no_dia").toString())
    }

    @Test fun `criar evento sempre manda todos os parametros com null explicito`() = runBlocking {
        servidor.enqueue(json("""{"id":"$ev","post_id":"$post"}"""))
        assertEquals(ev, api().criarEvento(dadosOk, null))
        val c = corpo()
        for (k in listOf("p_post", "p_titulo", "p_descricao", "p_inicio", "p_fim", "p_dia_inteiro", "p_local", "p_link", "p_endereco")) assertTrue("falta $k", c.containsKey(k))
        assertEquals(JsonNull, c.getValue("p_fim"))
        assertEquals(JsonNull, c.getValue("p_link"))
        assertFalse(c.containsKey("p_capa") && c.getValue("p_capa") !is JsonNull)
    }

    @Test fun `criar evento com capa sobe a imagem antes e manda o caminho`() = runBlocking {
        servidor.enqueue(json("{}")) // upload
        servidor.enqueue(json("""{"id":"$ev","post_id":"$post"}"""))
        api().criarEvento(dadosOk, imagem())
        val up = servidor.takeRequest()
        assertTrue(up.path!!.matches(Regex("/storage/v1/object/posts/$eu/[0-9a-f-]{36}/0\\.webp")))
        assertEquals("false", up.getHeader("x-upsert"))
        val c = corpo()
        val capa = c.getValue("p_capa").jsonObject
        assertEquals("${eu}/${c.getValue("p_post").toString().trim('"')}/0.webp", capa.getValue("path").toString().trim('"'))
        assertEquals("800", capa.getValue("largura").toString())
    }

    @Test fun `criar evento recusado pelo banco apaga a capa enviada`() = runBlocking {
        servidor.enqueue(json("{}")) // upload
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"code":"P0001","message":"limite_eventos"}"""))
        servidor.enqueue(json("{}")) // apagar
        try { api().criarEvento(dadosOk, imagem()); fail("deveria falhar") } catch (e: ErroApi) { assertEquals("limite_eventos", e.codigo) }
        servidor.takeRequest(); servidor.takeRequest()
        val del = servidor.takeRequest()
        assertEquals("DELETE", del.method)
        assertTrue(del.path!!.startsWith("/storage/v1/object/posts"))
    }

    @Test fun `editar evento manda todos os parametros e remover capa so sem imagem nova`() = runBlocking {
        servidor.enqueue(json("{}"))
        api().editarEvento(ev, post, null, dadosOk, null, removerCapa = true)
        val c = corpo()
        assertEquals("true", c.getValue("p_remover_capa").toString())
        assertEquals(JsonNull, c.getValue("p_fim"))
        assertEquals(JsonNull, c.getValue("p_capa"))
    }

    @Test fun `editar evento com nova capa nao reaproveita o nome da capa atual`() = runBlocking {
        val atual = "$eu/$post/0.webp"
        servidor.enqueue(json("{}")) // upload
        servidor.enqueue(json("{}")) // editar
        api().editarEvento(ev, post, atual, dadosOk, imagem(), removerCapa = false)
        val up = servidor.takeRequest()
        assertEquals("/storage/v1/object/posts/$eu/$post/1.webp", up.path)
        val capa = corpo().getValue("p_capa").jsonObject
        assertEquals("$eu/$post/1.webp", capa.getValue("path").toString().trim('"'))
    }

    @Test fun `cancelar remover e organizadores usam as funcoes do banco`() = runBlocking {
        servidor.enqueue(json("{}")); servidor.enqueue(json("{}")); servidor.enqueue(json("{}")); servidor.enqueue(json("true"))
        api().cancelarEvento(ev, "  ")
        assertEquals(JsonNull, corpo().getValue("p_motivo"))
        api().removerEvento(ev, "conteúdo impróprio")
        assertEquals("/rest/v1/rpc/evento_remover", servidor.takeRequest().path)
        api().revogarOrganizador(eu)
        assertEquals("/rest/v1/rpc/evento_revogar_organizador", servidor.takeRequest().path)
        assertTrue(api().souOrganizador())
        assertEquals("/rest/v1/rpc/evento_sou_organizador", servidor.takeRequest().path)
    }

    @Test fun `erro do banco de evento cancelado passa com o codigo`() = runBlocking {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"code":"P0001","message":"evento_cancelado"}"""))
        try { api().lembrarEvento(ev, true, false); fail("deveria falhar") } catch (e: ErroApi) { assertEquals("evento_cancelado", e.codigo) }
    }

    // --- Endereço e mapa (ticket 54) ---
    @Test fun `endereco opcional e validado como uma linha de 5 a 200 caracteres`() {
        assertEquals("", pronto(campos()).endereco)
        assertEquals("Av. Paulista, 1000, São Paulo", pronto(campos().copy(endereco = "  Av. Paulista, 1000, São Paulo  ")).endereco)
        for (ruim in listOf("Rua", "a".repeat(201), "Rua A, 1\nRua B, 2", "Rua A, 1\u202E")) {
            assertNotNull("deveria recusar: $ruim", erros(campos().copy(endereco = ruim)).endereco)
        }
    }

    @Test fun `endereco vindo do banco so vale limpo`() {
        assertEquals("Rua A, 10", LogicaEventos.enderecoSeguro(" Rua A, 10 "))
        for (ruim in listOf(null, "", "Rua", "a".repeat(201), "Rua A\nB 12", "Rua A, 1\u202E")) assertNull(LogicaEventos.enderecoSeguro(ruim))
    }

    @Test fun `links de mapa levam so o endereco codificado em dominio fixo`() {
        val https = LogicaEventos.linkMapa("Rua A, 10 & b=1#x?y=z")
        assertTrue(https.startsWith("https://www.google.com/maps/search/?api=1&query="))
        assertFalse(https.substringAfter("query=").let { '&' in it || '#' in it || '?' in it })
        assertEquals("geo:0,0?q=Rua%20A%2C%2010", LogicaEventos.uriGeo("Rua A, 10"))
        assertTrue(LogicaEventos.linkMapa("https://evil.example/x").startsWith("https://www.google.com/"))
    }

    @Test fun `criar manda p_endereco como texto e vazio quando nao ha endereco`() = runBlocking {
        servidor.enqueue(json("""{"id":"$ev","post_id":"$post"}"""))
        api().criarEvento(dadosOk.copy(endereco = "Rua A, 10"), null)
        assertEquals("Rua A, 10", corpo().getValue("p_endereco").jsonPrimitive.content)
        servidor.enqueue(json("""{"id":"$ev","post_id":"$post"}"""))
        api().criarEvento(dadosOk, null)
        assertEquals("", corpo().getValue("p_endereco").jsonPrimitive.content)
    }

    // --- Busca e calendário (ticket 67) ---

    private fun resumo(id: String, titulo: String, local: String, inicio: String, estado: String = "ativo", fim: String? = null) =
        br.com.jrlemedev.estagram.rede.ResumoEventoApp(id = id, titulo = titulo, inicio = inicio, fim = fim, terminaEm = fim ?: inicio, local = local, estado = estado)

    @Test fun `busca ignora acento e maiuscula e olha titulo e local`() {
        val l = listOf(
            resumo("1", "Café com a diretoria", "Copa", "2027-01-06T12:00:00Z"),
            resumo("2", "Treinamento", "Auditório principal", "2027-01-07T12:00:00Z"),
        )
        assertEquals(listOf("1"), br.com.jrlemedev.estagram.eventos.FiltroEventos.filtrar(l, "CAFE", null).map { it.id })
        assertEquals(listOf("2"), br.com.jrlemedev.estagram.eventos.FiltroEventos.filtrar(l, " auditorio ", null).map { it.id })
        assertEquals(2, br.com.jrlemedev.estagram.eventos.FiltroEventos.filtrar(l, "   ", null).size)
        assertTrue(br.com.jrlemedev.estagram.eventos.FiltroEventos.filtrar(l, "xyz", null).isEmpty())
    }

    @Test fun `filtro por dia usa Brasilia e combina com a busca`() {
        val l = listOf(
            resumo("1", "Reunião", "Sala 1", "2027-01-06T12:00:00Z"),
            resumo("2", "Reunião tarde", "Sala 2", "2027-01-07T02:30:00Z"), // 23:30 do dia 6 em Brasília
            resumo("3", "Outro", "Sala 3", "2027-01-07T15:00:00Z"),
        )
        val dia6 = java.time.LocalDate.of(2027, 1, 6)
        assertEquals(listOf("1", "2"), br.com.jrlemedev.estagram.eventos.FiltroEventos.filtrar(l, "", dia6).map { it.id })
        assertEquals(listOf("2"), br.com.jrlemedev.estagram.eventos.FiltroEventos.filtrar(l, "tarde", dia6).map { it.id })
    }

    @Test fun `dias com evento, mes inicial e grade do mes`() {
        val l = listOf(resumo("1", "A", "x", "2027-02-10T12:00:00Z"), resumo("2", "B", "x", "2027-02-10T18:00:00Z"))
        val f = br.com.jrlemedev.estagram.eventos.FiltroEventos
        assertEquals(setOf(java.time.LocalDate.of(2027, 2, 10)), f.diasComEvento(l))
        assertEquals(java.time.YearMonth.of(2027, 2), f.mesInicial(l, java.time.LocalDate.of(2026, 12, 28)))
        assertEquals(java.time.YearMonth.of(2026, 12), f.mesInicial(emptyList(), java.time.LocalDate.of(2026, 12, 28)))
        val jan = f.gradeDoMes(java.time.YearMonth.of(2027, 1))
        assertEquals(5, jan.vazios) // 1/1/2027 é sexta-feira
        assertEquals(31, jan.dias.size)
        assertEquals(29, f.gradeDoMes(java.time.YearMonth.of(2028, 2)).dias.size)
        assertEquals("Janeiro de 2027", f.rotuloMes(java.time.YearMonth.of(2027, 1)))
        assertEquals("06/01", f.diaCurto(java.time.LocalDate.of(2027, 1, 6)))
    }

    @Test fun `destaque prefere o que esta acontecendo e so existe na aba proximos`() {
        val agora = java.time.Instant.parse("2027-01-06T13:00:00Z")
        val f = br.com.jrlemedev.estagram.eventos.FiltroEventos
        val l = listOf(
            resumo("1", "Futuro", "x", "2027-01-08T12:00:00Z", fim = "2027-01-08T13:00:00Z"),
            resumo("2", "Agora", "x", "2027-01-06T12:00:00Z", fim = "2027-01-06T14:00:00Z"),
        )
        assertEquals("2", f.destaque(l, agora, true)?.id)
        assertEquals("1", f.destaque(l.take(1), agora, true)?.id)
        assertEquals(null, f.destaque(l, agora, false))
        assertEquals(null, f.destaque(listOf(resumo("3", "Cancelado", "x", "2027-01-08T12:00:00Z", estado = "cancelado")), agora, true))
    }
}
