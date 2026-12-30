package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.cache.CacheEmMemoria
import br.com.jrlemedev.estagram.eventos.FaixaEventos
import br.com.jrlemedev.estagram.feed.FeedViewModel
import br.com.jrlemedev.estagram.rede.AbaEventos
import br.com.jrlemedev.estagram.rede.AbaFeed
import br.com.jrlemedev.estagram.rede.CursorFeed
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.EventoNoFeed
import br.com.jrlemedev.estagram.rede.FonteEventos
import br.com.jrlemedev.estagram.rede.FonteFeed
import br.com.jrlemedev.estagram.rede.LembreteEvento
import br.com.jrlemedev.estagram.rede.PaginaFeed
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.rede.ResumoEventoApp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.lang.reflect.Proxy
import java.time.Instant
import java.time.OffsetDateTime

/** Faixa "Próximos eventos" (ticket 70b): mesmos casos de `faixa.test.ts` da web, mais a carga no feed. */
@OptIn(ExperimentalCoroutinesApi::class)
class FaixaEventosTest {
    private fun em(t: String): Instant = OffsetDateTime.parse("$t:00-03:00").toInstant()
    private fun iso(t: String) = em(t).toString()
    private val agora = em("2026-12-30T10:00")

    private fun ev(id: String, inicio: String, termina: String, estado: String = "ativo") = ResumoEventoApp(
        id = id, titulo = "Evento $id", inicio = iso(inicio), fim = iso(termina), terminaEm = iso(termina), local = "Sede", estado = estado,
        capaPath = "a/b/0.webp", trecho = "descrição", instanteVespera = iso(inicio), instanteNoDia = iso(inicio),
    )
    private fun ids(l: List<ResumoEventoApp>, quando: Instant = agora) = FaixaEventos.selecionar(l, quando).map { it.id }

    @Before fun abrir() { Dispatchers.setMain(UnconfinedTestDispatcher()) }
    @After fun fechar() { Dispatchers.resetMain() }

    // --- Regras ---

    @Test fun `tira cancelado, terminado e data ilegivel e mantem em andamento`() {
        assertEquals(
            listOf("andamento"),
            ids(listOf(
                ev("cancelado", "2026-12-31T10:00", "2026-12-31T11:00", "cancelado"),
                ev("terminou", "2026-12-30T08:00", "2026-12-30T10:00"),
                ev("ruim", "2026-12-31T10:00", "2026-12-31T11:00").copy(inicio = "ontem"),
                ev("andamento", "2026-12-30T09:00", "2026-12-30T10:01"),
            )),
        )
    }

    @Test fun `o limite e o dia D mais 14 inteiro em Brasilia`() {
        val l = listOf(ev("d14", "2027-01-13T23:59", "2027-01-14T01:00"), ev("d15", "2027-01-14T00:00", "2027-01-14T01:00"))
        assertEquals(listOf("d14"), ids(l))
        assertEquals(listOf("d14"), ids(l, em("2026-12-30T23:30"))) // já é dia 31 em UTC
        assertEquals(listOf("d14", "d15"), ids(l, em("2026-12-31T00:00")))
    }

    @Test fun `quem comecou antes de hoje vai para o fim e o corte de 5 vem por ultimo`() {
        val campanha = ev("campanha", "2026-12-21T00:00", "2027-01-02T00:00")
        assertEquals(
            listOf("hoje", "a", "b", "campanha"),
            ids(listOf(campanha, ev("b", "2026-12-31T08:00", "2026-12-31T09:00"), ev("a", "2026-12-31T08:00", "2026-12-31T09:00"), ev("hoje", "2026-12-30T09:00", "2026-12-30T11:00"))),
        )
        val cinco = (1..5).map { ev("e$it", "2027-01-0${it}T10:00", "2027-01-0${it}T11:00") }
        assertEquals(listOf("e1", "e2", "e3", "e4", "e5"), ids(listOf(campanha) + cinco))
        assertEquals(listOf("e1", "e2", "e3", "e4", "campanha"), ids(listOf(campanha) + cinco.take(4)))
    }

    @Test fun `selo de proximidade`() {
        fun r(t: String, quando: Instant = agora) = FaixaEventos.proximidade(iso(t), quando).rotulo
        assertEquals("Acontecendo agora", r("2026-12-21T00:00"))
        assertEquals("Acontecendo agora", r("2026-12-30T10:00"))
        assertEquals("Hoje", r("2026-12-30T10:01"))
        assertEquals("Amanhã", r("2026-12-31T00:00"))
        assertEquals("Amanhã", r("2026-12-31T00:10", em("2026-12-30T23:50")))
        assertEquals("Em 6 dias", r("2027-01-05T14:00"))
    }

    @Test fun `horario curto`() {
        fun h(i: String, f: String?, dia: Boolean = false) = FaixaEventos.horarioCurto(iso(i), f?.let { iso(it) }, dia)
        assertEquals("09:00 – 11:00", h("2026-12-30T09:00", "2026-12-30T11:00"))
        assertEquals("09:00", h("2026-12-30T09:00", null))
        assertEquals("14:00 · até 02/01 às 17:00", h("2026-12-30T14:00", "2027-01-02T17:00"))
        assertEquals("Dia inteiro", h("2026-12-30T00:00", "2026-12-30T00:00", true))
        assertEquals("Dia inteiro · até 02/01", h("2026-12-30T00:00", "2027-01-02T00:00", true))
    }

    @Test fun `lembrar-me some so com os dois horarios vencidos e sem lembrete`() {
        val vencido = iso("2026-12-30T10:00"); val futuro = iso("2026-12-30T10:01")
        assertFalse(FaixaEventos.podeLembrar(LembreteEvento(), vencido, vencido, agora))
        assertFalse(FaixaEventos.podeLembrar(LembreteEvento(), null, null, agora))
        assertTrue(FaixaEventos.podeLembrar(LembreteEvento(), vencido, futuro, agora))
        assertTrue(FaixaEventos.podeLembrar(LembreteEvento(vespera = true), vencido, vencido, agora))
    }

    // --- Carga no feed ---

    /** Só `listarEventos` responde; qualquer outra chamada falha o teste. */
    private class EventosFalsos(var resposta: () -> List<ResumoEventoApp>) :
        FonteEventos by (Proxy.newProxyInstance(FonteEventos::class.java.classLoader, arrayOf(FonteEventos::class.java)) { _, m, _ -> error("inesperado: ${m.name}") } as FonteEventos) {
        val abas = ArrayList<AbaEventos>()
        override suspend fun listarEventos(aba: AbaEventos): List<ResumoEventoApp> { abas += aba; return resposta() }
    }
    private class FeedFixo(val posts: List<PostFeed>) : FonteFeed {
        override suspend fun feed(aba: AbaFeed, cursor: CursorFeed?, tamanho: Int) = PaginaFeed(posts, null)
    }
    private val um = ev("x", "2026-12-31T08:00", "2026-12-31T09:00")
    private val post = PostFeed(
        id = "p", texto = "t", criadoEm = "2026-01-01T10:00:00Z", autorId = "u", autorUsuario = "ana", autorNome = "Ana",
        evento = EventoNoFeed(id = "x", titulo = "Evento x", inicio = um.inicio, terminaEm = um.terminaEm, local = "Sede"),
    )

    @Test fun `carrega os proximos com o feed e ao atualizar, sem descricao nem capa`() {
        val f = EventosFalsos { listOf(um) }
        val vm = FeedViewModel(FeedFixo(emptyList()), {}, io = Dispatchers.Main, eventos = f)
        val e = vm.estado.value.proximosEventos.single()
        assertEquals("x", e.id); assertNull(e.trecho); assertNull(e.capaPath)
        f.resposta = { emptyList() }
        vm.atualizar()
        assertTrue(vm.estado.value.proximosEventos.isEmpty())
        assertEquals(listOf(AbaEventos.PROXIMOS, AbaEventos.PROXIMOS), f.abas)
    }

    @Test fun `falha nos eventos nao atrapalha o feed`() {
        val vm = FeedViewModel(FeedFixo(listOf(post)), {}, io = Dispatchers.Main, eventos = EventosFalsos { throw ErroApi(ErroApi.Tipo.SERVIDOR) })
        assertTrue(vm.estado.value.proximosEventos.isEmpty())
        assertEquals(listOf("p"), vm.estado.value.atual.posts.map { it.id })
        assertNull(vm.estado.value.atual.erro); assertNull(vm.estado.value.aviso)
    }

    @Test fun `sem internet a faixa sai e volta com a conexao`() {
        val rede = MutableSharedFlow<Boolean>(replay = 1)
        val vm = FeedViewModel(FeedFixo(listOf(post)), {}, "u-1", CacheEmMemoria(), rede, io = Dispatchers.Main, eventos = EventosFalsos { listOf(um) })
        assertEquals(1, vm.estado.value.proximosEventos.size)
        rede.tryEmit(false)
        assertTrue(vm.estado.value.proximosEventos.isEmpty())
        rede.tryEmit(true)
        assertEquals(1, vm.estado.value.proximosEventos.size)
    }

    @Test fun `o lembrete salvo muda na faixa e no post do mesmo evento`() {
        val vm = FeedViewModel(FeedFixo(listOf(post)), {}, io = Dispatchers.Main, eventos = EventosFalsos { listOf(um, um.copy(id = "y")) })
        vm.atualizarLembreteEvento("x", vespera = false, noDia = true)
        assertEquals(listOf(true, false), vm.estado.value.proximosEventos.map { it.lembrete.ativo })
        assertEquals(LembreteEvento(noDia = true), vm.estado.value.atual.posts.single().evento?.meuLembrete)
    }
}
