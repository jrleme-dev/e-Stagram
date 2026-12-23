package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.boletim.LogicaBoletim
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Ticket 53 (Android): leitura estrita do boletim devolvido pelo banco. */
class BoletimTest {
    private val id = "11111111-2222-3333-4444-555555555555"
    private fun json(resumo: String = "\"Resumo\"", itens: String = """[{"titulo":"A","texto":"B"}]""", idv: String = id) =
        """{"id":"$idv","versao":"2026.12.23","titulo":"Novidades","resumo":$resumo,"publicado_em":"2026-12-23T12:00:00Z","nome":"Maria Souza","itens":$itens}"""

    @Test fun le_um_boletim_valido() {
        val b = LogicaBoletim.ler(json())!!
        assertEquals("2026.12.23", b.versao); assertEquals(1, b.itens.size); assertEquals("Maria", LogicaBoletim.primeiroNome(b.nome))
    }

    @Test fun resumo_pode_ser_nulo() = assertNull(LogicaBoletim.ler(json(resumo = "null"))!!.resumo)

    @Test fun rejeita_o_que_foge_do_formato() {
        assertNull(LogicaBoletim.ler("null"))
        assertNull(LogicaBoletim.ler("lixo"))
        assertNull(LogicaBoletim.ler(json(idv = "nao-e-uuid")))
        assertNull(LogicaBoletim.ler(json(itens = "[]")))
        assertNull(LogicaBoletim.ler(json(itens = """[{"titulo":"","texto":"B"}]""")))
        assertNull(LogicaBoletim.ler(json(itens = """[{"titulo":"${"x".repeat(61)}","texto":"B"}]""")))
        assertNull(LogicaBoletim.ler(json(itens = """[{"titulo":"A","texto":"${"y".repeat(241)}"}]""")))
        assertNull(LogicaBoletim.ler(json(itens = (1..21).joinToString(",", "[", "]") { """{"titulo":"A$it","texto":"B"}""" })))
        assertNull(LogicaBoletim.ler(json(resumo = "\"${"r".repeat(201)}\"")))
        assertNull(LogicaBoletim.ler(json(resumo = "5")))
    }

    @Test fun html_vira_texto_e_nao_e_interpretado() {
        val b = LogicaBoletim.ler(json(itens = """[{"titulo":"<b>x</b>","texto":"<script>1</script>"}]"""))!!
        assertTrue(b.itens[0].titulo.startsWith("<b>")) // permanece como texto literal; Compose Text não interpreta HTML
    }
}
