package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.design.EstagramFestivos
import br.com.jrlemedev.estagram.festivos.ArmazemFestivo
import br.com.jrlemedev.estagram.festivos.CalendarioFestivo
import br.com.jrlemedev.estagram.festivos.ControleFestivo
import br.com.jrlemedev.estagram.festivos.Excecoes
import br.com.jrlemedev.estagram.festivos.FonteFestivos
import br.com.jrlemedev.estagram.ui.brilho
import br.com.jrlemedev.estagram.ui.deslocamentoFlutuar
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate

private class ArmazemFalso : ArmazemFestivo {
    val m = HashMap<String, String>()
    override fun texto(chave: String) = m[chave]
    override fun gravar(chave: String, valor: String?) { if (valor == null) m.remove(chave) else m[chave] = valor }
}

private class FonteFalsa(var json: String = """{"desligadas":[],"extras":[]}""", var falha: Boolean = false) : FonteFestivos {
    override suspend fun excecoesFestivas(): String { if (falha) throw java.io.IOException("sem rede"); return json }
    override suspend fun desligarFesta(festa: String, ano: Int, desligar: Boolean) {}
    override suspend fun criarFestaExtra(nome: String, saudacao: String?, paleta: String, inicio: LocalDate, fim: LocalDate) {}
    override suspend fun removerFestaExtra(id: String) {}
}

class FestivosTest {
    private fun d(s: String): LocalDate = LocalDate.parse(s)
    private val ID = "11111111-2222-3333-4444-555555555555"

    @Test fun `janelas de 2026 a 2035 iguais a tabela de referencia do pacote de tokens`() {
        val arq = File("../../../packages/design-tokens/dist/festivos-casos.json")
        assumeTrue("rode 'npm run build -w @e-stagram/design-tokens' para gerar festivos-casos.json", arq.exists())
        val casos = Json.parseToJsonElement(arq.readText()) as JsonArray
        assertEquals(80, casos.size)
        for (c in casos) {
            val o = c.jsonObject
            val data = CalendarioFestivo.dataPorId(o["id"]!!.jsonPrimitive.content)!!
            val ano = o["ano"]!!.jsonPrimitive.content.toInt()
            val (ini, fim) = CalendarioFestivo.janela(data, ano)
            assertEquals("${data.id} $ano início", o["inicio"]!!.jsonPrimitive.content, ini.toString())
            assertEquals("${data.id} $ano fim", o["fim"]!!.jsonPrimitive.content, fim.toString())
        }
    }

    @Test fun `pascoa e domingos conhecidos`() {
        assertEquals(d("2026-04-05"), CalendarioFestivo.pascoa(2026))
        assertEquals(d("2027-03-28"), CalendarioFestivo.pascoa(2027))
        assertEquals(d("2026-05-10"), CalendarioFestivo.enesimo(2026, 5, 0, 2))
        assertEquals(d("2026-08-09"), CalendarioFestivo.enesimo(2026, 8, 0, 2))
    }

    @Test fun `tema do dia nas bordas das janelas`() {
        fun id(s: String) = CalendarioFestivo.festivoDoDia(d(s))?.paletaId
        assertNull(id("2026-12-19")); assertEquals("natal", id("2026-12-20")); assertEquals("natal", id("2026-12-25")); assertNull(id("2026-12-26"))
        assertNull(id("2026-12-27")); assertEquals("anoNovo", id("2026-12-28")); assertEquals("anoNovo", id("2027-01-01")); assertNull(id("2027-01-02"))
        assertEquals("pascoa", id("2026-04-04")); assertEquals("pascoa", id("2026-04-06")); assertNull(id("2026-04-07"))
        assertEquals("maes", id("2026-05-08")); assertEquals("trabalhador", id("2026-05-01")); assertEquals("junina", id("2026-06-24"))
        assertEquals("criancas", id("2026-10-12"))
    }

    @Test fun `banner so nas datas com saudacao e apoio de texto fixo`() {
        assertTrue(CalendarioFestivo.festivoDoDia(d("2026-12-23"))!!.banner)
        assertEquals("Que a gente encontre tempo para estar junto.", CalendarioFestivo.festivoDoDia(d("2026-12-23"))!!.apoio)
        assertFalse(CalendarioFestivo.festivoDoDia(d("2026-05-01"))!!.banner)
        assertFalse(CalendarioFestivo.festivoDoDia(d("2026-06-24"))!!.banner)
        assertNull(CalendarioFestivo.festivoDoDia(d("2026-06-24"))!!.saudacao)
    }

    @Test fun `desligar vale so no ano e extra vence a padrao`() {
        val off = Excecoes(desligadas = setOf("natal:2026"))
        assertNull(CalendarioFestivo.festivoDoDia(d("2026-12-23"), off))
        assertEquals("natal", CalendarioFestivo.festivoDoDia(d("2027-12-23"), off)?.paletaId)
        val extra = CalendarioFestivo.lerExcecoes("""{"desligadas":[],"extras":[{"id":"$ID","nome":"Aniversário","saudacao":"Parabéns!","paleta":"criancas","inicio":"2026-12-22","fim":"2026-12-24"}]}""")
        val f = CalendarioFestivo.festivoDoDia(d("2026-12-23"), extra)!!
        assertEquals("criancas", f.paletaId); assertEquals("extra:$ID", f.chave); assertTrue(f.banner); assertEquals("Parabéns!", f.saudacao)
        assertEquals("natal", CalendarioFestivo.festivoDoDia(d("2026-12-25"), extra)?.paletaId)
        val semTexto = CalendarioFestivo.lerExcecoes("""{"extras":[{"id":"$ID","nome":"Só cores","saudacao":"  ","paleta":"maes","inicio":"2026-12-22","fim":"2026-12-24"}]}""")
        assertFalse(CalendarioFestivo.festivoDoDia(d("2026-12-23"), semTexto)!!.banner)
    }

    @Test fun `excecoes malformadas sao ignoradas`() {
        assertEquals(Excecoes.NENHUMA, CalendarioFestivo.lerExcecoes(null))
        assertEquals(Excecoes.NENHUMA, CalendarioFestivo.lerExcecoes("lixo{"))
        assertEquals(Excecoes.NENHUMA, CalendarioFestivo.lerExcecoes("[1,2]"))
        val ruim = CalendarioFestivo.lerExcecoes(
            """{"desligadas":["natal:2026","<x>:1","a:b",7],"extras":[
              {"id":"x","nome":"sem uuid","paleta":"natal","inicio":"2026-12-22","fim":"2026-12-24"},
              {"id":"$ID","nome":"paleta fora","paleta":"#ff0000","inicio":"2026-12-22","fim":"2026-12-24"},
              {"id":"$ID","nome":"data ruim","paleta":"natal","inicio":"2026-13-40","fim":"2026-12-24"},
              {"id":"$ID","nome":"${"n".repeat(80)}","saudacao":"${"s".repeat(100)}","paleta":"natal","inicio":"2026-12-22","fim":"2026-12-24"}]}""",
        )
        assertEquals(setOf("natal:2026"), ruim.desligadas)
        assertEquals(1, ruim.extras.size)
        assertEquals(40, ruim.extras[0].nome.length); assertEquals(60, ruim.extras[0].saudacao!!.length)
    }

    @Test fun `data de Brasilia`() {
        // 02:30 UTC de 24/12 ainda é 23/12 em Brasília (UTC-3).
        val agora = java.time.ZonedDateTime.parse("2026-12-24T02:30:00Z")
        assertEquals(d("2026-12-23"), CalendarioFestivo.hojeBrasilia(agora))
    }

    @Test fun `chave de dispensa por conta, data e ano de inicio`() {
        val ano = CalendarioFestivo.festivoDoDia(d("2027-01-01"))!!
        assertEquals("festivo_dispensa:u1:anoNovo:2026", CalendarioFestivo.chaveDispensa("u1", ano))
        assertEquals(CalendarioFestivo.chaveDispensa("u1", ano), CalendarioFestivo.chaveDispensa("u1", CalendarioFestivo.festivoDoDia(d("2026-12-30"))!!))
        assertFalse(CalendarioFestivo.chaveDispensa("u2", ano) == CalendarioFestivo.chaveDispensa("u1", ano))
    }

    @Test fun `controle - preferencia, dispensa por conta e login so com o calendario do codigo`() {
        val arm = ArmazemFalso()
        var hoje = d("2026-12-23")
        val c = ControleFestivo(arm, { hoje }, { 1_000_000L })
        assertTrue(c.ativo); assertEquals("natal", c.festivo?.paletaId)
        c.alterarAtivo(false); assertNull(c.festivo); assertEquals("0", arm.m[ControleFestivo.CHAVE_ATIVO])
        assertEquals("natal", c.festivoDoDia?.paletaId)
        c.alterarAtivo(true); assertNull(arm.m[ControleFestivo.CHAVE_ATIVO])
        assertFalse(ControleFestivo(arm).let { !it.ativo })

        c.entrou("u1")
        val f = c.festivo!!
        assertFalse(c.dispensada(f)); c.dispensar(f, true); assertTrue(c.dispensada(f))
        c.saiu(); c.entrou("u2"); assertFalse(c.dispensada(c.festivo!!))   // outra conta: não herda a dispensa
        c.saiu(); c.entrou("u1"); assertTrue(c.dispensada(c.festivo!!))
        c.dispensar(c.festivo!!, false); assertFalse(c.dispensada(c.festivo!!))

        // Virada do dia.
        hoje = d("2026-12-26"); c.recalcular(); assertNull(c.festivo)
    }

    @Test fun `controle - excecoes do banco valem logado, ficam guardadas e falha mantem o ultimo valor`() = runBlocking {
        val arm = ArmazemFalso()
        var agora = 100_000_000L
        val c = ControleFestivo(arm, { d("2026-12-23") }, { agora })
        val fonte = FonteFalsa("""{"desligadas":["natal:2026"],"extras":[]}""")
        assertTrue(c.precisaAtualizar())
        c.atualizar(fonte)
        assertFalse(c.precisaAtualizar())
        // Deslogado (tela de acesso): só o calendário do código, o "desligar" do admin não vale.
        assertEquals("natal", c.festivo?.paletaId)
        c.entrou("u1"); assertNull(c.festivo)
        agora += ControleFestivo.SEIS_HORAS_MS + 1; assertTrue(c.precisaAtualizar())
        fonte.falha = true; c.atualizar(fonte); assertNull(c.festivo)         // sem rede: mantém o último valor
        // Reinício do app: lê o valor guardado.
        val novo = ControleFestivo(arm, { d("2026-12-23") }, { agora }); novo.entrou("u1"); assertNull(novo.festivo)
        // Prévia do admin: local, não grava e vence até a preferência desligada.
        c.alterarAtivo(false); c.verPrevia("pais"); assertEquals("pais", c.festivo?.paletaId); c.verPrevia(null); assertNull(c.festivo)
        assertNull(c.festivoDoDia)   // logado e natal desligado pelo admin
    }

    @Test fun `controle - depois de desligar ou criar data o tema muda na hora e a decoracao reabre`() = runBlocking {
        val c = ControleFestivo(ArmazemFalso(), { d("2026-12-23") }, { 100_000_000L })
        c.entrou("admin")
        val fonte = FonteFalsa()
        c.atualizar(fonte); assertEquals("natal", c.festivo?.paletaId)
        val abertura = c.abertura
        // Admin desliga o Natal: some o tema e a decoração reabre.
        fonte.json = """{"desligadas":["natal:2026"],"extras":[]}"""
        c.atualizar(fonte); assertNull(c.festivo); assertTrue(c.abertura > abertura)
        // Admin cria uma data extra para hoje: o tema novo aparece, sem reiniciar.
        fonte.json = """{"desligadas":["natal:2026"],"extras":[{"id":"$ID","nome":"Festa","saudacao":null,"paleta":"junina","inicio":"2026-12-23","fim":"2026-12-24"}]}"""
        val aberturaSemTema = c.abertura
        c.atualizar(fonte); assertEquals("junina", c.festivo?.paletaId); assertTrue(c.abertura > aberturaSemTema)
        // Releitura sem mudança não reabre a decoração.
        val estavel = c.abertura
        c.atualizar(fonte); assertEquals(estavel, c.abertura)
        // Preferência do aparelho continua mandando: desligada, nada aparece; religada, volta o tema novo.
        c.alterarAtivo(false); assertNull(c.festivo); c.alterarAtivo(true); assertEquals("junina", c.festivo?.paletaId)
    }

    @Test fun `animacao da arte e limitada e termina no quadro final`() {
        for (t in listOf(0f, 100f, 1000f, 2100f, 4200f, 9000f)) {
            val y = deslocamentoFlutuar(t, 52); assertTrue("y=$y", y in -5f..0f)
            val b = brilho(t, 120); assertTrue("b=$b", b in 0f..1f)
        }
        assertEquals(0f, deslocamentoFlutuar(9000f, 0), 0f)
        assertEquals(1f, brilho(9000f, 0), 0f)
        assertEquals(0f, deslocamentoFlutuar(10f, 500), 0f)
        assertEquals(EstagramFestivos.datas.size, 8)
    }
}
