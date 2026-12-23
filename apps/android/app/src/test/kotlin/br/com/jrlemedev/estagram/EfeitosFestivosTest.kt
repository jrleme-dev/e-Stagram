package br.com.jrlemedev.estagram

import androidx.compose.ui.graphics.Color
import br.com.jrlemedev.estagram.design.EstagramArtes
import br.com.jrlemedev.estagram.design.EstagramFestivos
import br.com.jrlemedev.estagram.festivos.ArmazemFestivo
import br.com.jrlemedev.estagram.festivos.AtributosVisuais
import br.com.jrlemedev.estagram.festivos.ControleFestivo
import br.com.jrlemedev.estagram.festivos.EstadoBotao
import br.com.jrlemedev.estagram.festivos.EstadoVisual
import br.com.jrlemedev.estagram.festivos.Etapa
import br.com.jrlemedev.estagram.festivos.TelaPrevia
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import kotlin.math.pow

private class ArmazemMem : ArmazemFestivo {
    val m = HashMap<String, String>()
    override fun texto(chave: String) = m[chave]
    override fun gravar(chave: String, valor: String?) { if (valor == null) m.remove(chave) else m[chave] = valor }
}

/** Ticket 51e (Android): regras do estado visual, preferências, arte e contraste. As telas só desenham o que este modelo manda. */
class EfeitosFestivosTest {
    private val ids = EstagramFestivos.datas.map { it.id }.distinct()

    @Test fun tema_efetivo_e_decoracao_seguem_as_preferencias() {
        for (id in ids) {
            assertEquals(AtributosVisuais(id, Etapa.DOIS, false), EstadoVisual.atributos(id, true, true))
            assertEquals(AtributosVisuais(id, null, false), EstadoVisual.atributos(id, true, false))
            // Tema desligado: nada, mesmo com "Efeitos decorativos" ligado (a escolha é preservada, não aplicada).
            assertEquals(AtributosVisuais(null, null, false), EstadoVisual.atributos(id, false, true))
        }
        assertEquals(AtributosVisuais(null, null, false), EstadoVisual.atributos(null, true, true))
        assertTrue(EstadoVisual.atributos("natal", true, true, quieto = true).quieto)
    }

    @Test fun matriz_completa_de_partes_visiveis() {
        var combinacoes = 0
        for (id in ids) for (efeitos in listOf(true, false)) for (quieto in listOf(true, false))
            for (tela in TelaPrevia.entries) for (botao in EstadoBotao.entries) {
                val a = EstadoVisual.atributos(id, true, efeitos, Etapa.DOIS, quieto)
                val p = EstadoVisual.partes(a, tela, botao)
                combinacoes++
                assertTrue(p.cores)
                assertEquals(efeitos, p.filete)
                // Enfeite: só com decoração e botão ativo (nunca desabilitado, carregando, confirmação ou destrutivo).
                assertEquals(efeitos && botao == EstadoBotao.ATIVO, p.enfeite)
                // Motivo: só Etapa 2, no feed, e nunca em Trabalhador/Junina.
                assertEquals(efeitos && tela == TelaPrevia.FEED && id != "trabalhador" && id != "junina", p.motivo)
                // Faixa de 10 dp: só Natal, Crianças e Junina.
                assertEquals(efeitos && id in setOf("natal", "criancas", "junina"), p.faixa)
                // Brilho: decoração ligada e animações não removidas.
                assertEquals(efeitos && !quieto, p.brilho)
            }
        assertEquals(ids.size * 2 * 2 * TelaPrevia.entries.size * EstadoBotao.entries.size, combinacoes)
    }

    @Test fun sem_tema_nada_e_visivel() {
        val p = EstadoVisual.partes(EstadoVisual.atributos(null, true, true), TelaPrevia.FEED, EstadoBotao.ATIVO)
        assertFalse(p.cores || p.filete || p.enfeite || p.motivo || p.faixa || p.brilho)
    }

    @Test fun arte_existe_para_todas_as_festas() {
        for (id in ids) {
            val arte = EstagramArtes.todas[id]
            assertNotNull(id, arte)
            assertTrue("enfeite de $id", arte!!.botao.isNotEmpty())
            val semMotivo = id == "trabalhador" || id == "junina"
            if (semMotivo) assertNull("motivo de $id", arte.cartao) else assertNotNull("motivo de $id", arte.cartao)
            val comFaixa = id in setOf("natal", "criancas", "junina")
            if (comFaixa) assertNotNull("faixa de $id", arte.tira) else assertNull("faixa de $id", arte.tira)
        }
    }

    @Test fun controle_guarda_e_restaura_as_preferencias() {
        val arm = ArmazemMem()
        val c = ControleFestivo(arm, { LocalDate.of(2026, 12, 24) })
        assertTrue(c.efeitos); assertFalse(c.removerAnimacoes)
        c.alterarEfeitos(false); c.alterarRemoverAnimacoes(true)
        val outro = ControleFestivo(arm, { LocalDate.of(2026, 12, 24) })
        assertFalse(outro.efeitos); assertTrue(outro.removerAnimacoes)
        // Tema desligado: nada visível, mas a escolha de efeitos fica preservada.
        outro.alterarEfeitos(true); outro.alterarAtivo(false)
        assertEquals(AtributosVisuais(null, null, true), outro.visual)
        assertTrue(outro.efeitos)
        outro.alterarAtivo(true)
        assertEquals("natal", outro.visual.festivo)
        assertEquals(Etapa.DOIS, outro.visual.efeitos)
    }

    @Test fun brilho_roda_uma_vez_por_abertura() {
        val c = ControleFestivo(ArmazemMem(), { LocalDate.of(2026, 12, 24) })
        assertTrue(c.brilhoPendente())
        c.aberturaExecutada = c.abertura
        assertFalse(c.brilhoPendente())
        // Ligar de novo o tema, mudar a decoração ou virar o dia abre uma nova rodada.
        c.alterarEfeitos(false); c.alterarEfeitos(true)
        assertTrue(c.brilhoPendente())
    }

    private fun luminancia(c: Color): Double {
        fun f(v: Float) = v.toDouble().let { if (it <= 0.03928) it / 12.92 else ((it + 0.055) / 1.055).pow(2.4) }
        return 0.2126 * f(c.red) + 0.7152 * f(c.green) + 0.0722 * f(c.blue)
    }
    private fun razao(a: Color, b: Color): Double {
        val x = luminancia(a); val y = luminancia(b)
        return (maxOf(x, y) + 0.05) / (minOf(x, y) + 0.05)
    }

    @Test fun destaque_ativo_mantem_contraste_nos_fundos_decorados() {
        for (d in EstagramFestivos.datas) for (p in listOf(d.claro, d.escuro)) {
            // Item ativo da barra: destaque sobre a seleção; barra e topo usam bgRaised.
            assertTrue("${d.id} destaque/selecao ${razao(p.accentDestaque, p.selection)}", razao(p.accentDestaque, p.selection) >= 4.5)
            assertTrue("${d.id} destaque/bgRaised ${razao(p.accentDestaque, p.bgRaised)}", razao(p.accentDestaque, p.bgRaised) >= 4.5)
            // Texto de link sobre o fundo de campo (seleção) e o fundo base.
            assertTrue("${d.id} link/selecao ${razao(p.actionLink, p.selection)}", razao(p.actionLink, p.selection) >= 4.5)
            assertTrue("${d.id} link/bgCanvas ${razao(p.actionLink, p.bgCanvas)}", razao(p.actionLink, p.bgCanvas) >= 4.5)
        }
    }
}
