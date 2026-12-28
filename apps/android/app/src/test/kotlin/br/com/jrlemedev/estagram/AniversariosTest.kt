package br.com.jrlemedev.estagram

import br.com.jrlemedev.estagram.aniversarios.DataAniversario
import br.com.jrlemedev.estagram.aniversarios.LogicaAniversarios
import br.com.jrlemedev.estagram.aniversarios.MesAno
import br.com.jrlemedev.estagram.notificacoes.DestinoNotificacao
import br.com.jrlemedev.estagram.notificacoes.TextoNotificacao
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.rede.PostFeed
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.dePost
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Ticket 69 (Android): regras puras dos aniversários (data, mês, leitura estrita do banco, cartão do feed e mensagens). */
class AniversariosTest {
    private val id = "11111111-2222-3333-4444-555555555555"

    @Test fun data_valida_inclui_29_de_fevereiro_e_recusa_impossiveis() {
        assertEquals(DataAniversario(2, 29), LogicaAniversarios.lerData(2, 29))
        assertEquals(DataAniversario(12, 31), LogicaAniversarios.lerData(12, 31))
        for ((m, d) in listOf(2 to 30, 4 to 31, 13 to 1, 0 to 5, 1 to 0, 6 to 32)) assertNull("$d/$m", LogicaAniversarios.lerData(m, d))
        assertNull(LogicaAniversarios.lerData(null, 1)); assertNull(LogicaAniversarios.lerData(1, null))
        assertEquals(listOf(29, 30, 31), listOf(2, 4, 12).map { LogicaAniversarios.diasDoMes(it) })
    }

    @Test fun rotulo_em_portugues() {
        assertEquals("15 de março", LogicaAniversarios.rotulo(DataAniversario(3, 15)))
        assertEquals("1º de março", LogicaAniversarios.rotulo(DataAniversario(3, 1)))
        assertEquals("dezembro de 2026", LogicaAniversarios.tituloMes(MesAno(2026, 12)))
    }

    @Test fun mes_vizinho_vira_o_ano_e_respeita_os_limites_do_banco() {
        assertEquals(MesAno(2027, 1), LogicaAniversarios.mesVizinho(MesAno(2026, 12), 1))
        assertEquals(MesAno(2026, 12), LogicaAniversarios.mesVizinho(MesAno(2027, 1), -1))
        assertNull(LogicaAniversarios.mesVizinho(MesAno(2020, 1), -1))
        assertNull(LogicaAniversarios.mesVizinho(MesAno(2100, 12), 1))
    }

    @Test fun texto_fixo_do_cartao() {
        assertEquals("Hoje é aniversário de Maria Souza", LogicaAniversarios.tituloCartao(listOf("Maria Souza")))
        assertEquals("Aniversariantes de hoje", LogicaAniversarios.tituloCartao(listOf("A", "B", "C")))
        assertEquals("Maria", LogicaAniversarios.primeiroNome("Maria Souza"))
    }

    @Test fun boletim_so_pergunta_com_o_item_e_sem_data() {
        assertTrue(LogicaAniversarios.deveAperguntar(listOf("Outra coisa", "Aniversários"), jaTemData = false))
        assertFalse(LogicaAniversarios.deveAperguntar(listOf("Aniversários"), jaTemData = true))
        assertFalse(LogicaAniversarios.deveAperguntar(listOf("Outra coisa"), jaTemData = false))
        assertFalse(LogicaAniversarios.deveAperguntar(listOf("aniversários do mês"), jaTemData = false))
    }

    @Test fun le_a_data_do_perfil() {
        assertEquals(DataAniversario(7, 21), LogicaAniversarios.lerDataDoPerfil("""[{"mes":7,"dia":21}]"""))
        assertNull(LogicaAniversarios.lerDataDoPerfil("[]"))
        assertNull(LogicaAniversarios.lerDataDoPerfil("lixo"))
        assertNull(LogicaAniversarios.lerDataDoPerfil("""[{"mes":2,"dia":30}]"""))
        assertNull(LogicaAniversarios.lerDataDoPerfil("""[{"mes":"7","dia":21}]"""))
    }

    private fun linha(extra: String = "") =
        """{"perfil_id":"$id","usuario":"maria","nome":"Maria Souza","avatar_path":null,"dia":5,"eu":false,"hoje":true,"post_id":"$id"$extra}"""

    @Test fun le_a_lista_do_mes_e_descarta_linhas_ruins() {
        val boa = LogicaAniversarios.lerLista("[${linha()}]")
        assertEquals(1, boa.size); assertEquals(5, boa[0].dia); assertTrue(boa[0].hoje); assertEquals(id, boa[0].postId)
        val ruins = listOf(
            linha().replace("\"dia\":5", "\"dia\":32"), linha().replace("maria", "MARIA!"), linha().replace(id, "nao-e-uuid"),
            linha().replace("\"eu\":false", "\"eu\":\"nao\""), linha().replace("\"nome\":\"Maria Souza\"", "\"nome\":\"\""),
        )
        for (r in ruins) assertTrue(r, LogicaAniversarios.lerLista("[$r]").isEmpty())
        assertTrue(LogicaAniversarios.lerLista("{}").isEmpty()); assertTrue(LogicaAniversarios.lerLista("lixo").isEmpty())
        assertNull(LogicaAniversarios.lerLista("[${linha().replace("\"post_id\":\"$id\"", "\"post_id\":null")}]")[0].postId)
    }

    @Test fun agrupa_por_dia_em_ordem() {
        val a = LogicaAniversarios.lerLista(
            "[${linha().replace("\"dia\":5", "\"dia\":20")},${linha().replace("\"dia\":5", "\"dia\":3")},${linha().replace("\"dia\":5", "\"dia\":20").replace("maria", "joao")}]",
        )
        assertEquals(listOf(3, 20), LogicaAniversarios.porDia(a).map { it.first })
        assertEquals(2, LogicaAniversarios.porDia(a)[1].second.size)
    }

    @Test fun post_do_feed_traz_o_cartao_so_quando_o_banco_manda() {
        val json = Json { ignoreUnknownKeys = true; explicitNulls = false }
        val base = """{"id":"$id","texto":"Hoje é aniversário de Maria","criado_em":"2026-12-28T03:05:00Z","autor_id":"$id","autor_usuario":"maria","autor_nome":"Maria"%s}"""
        val comum = json.decodeFromString(PostFeed.serializer(), base.format(""))
        assertNull(comum.aniversario)
        val cartao = json.decodeFromString(
            PostFeed.serializer(),
            base.format(""","aniversario":{"dia":"2026-12-28","visto":false,"pessoas":[{"id":"$id","usuario":"maria","nome":"Maria Souza","eu":true}]}"""),
        )
        val a = cartao.aniversario
        assertNotNull(a); assertEquals("2026-12-28", a!!.dia); assertFalse(a.visto); assertTrue(a.pessoas.single().eu)
        assertFalse(cartao.ehMeu)
    }

    @Test fun mensagens_fixas_dos_erros_do_banco() {
        assertTrue(Mensagens.dePost(ErroApi(ErroApi.Tipo.SERVIDOR, "aniversario_invalido")).contains("data de aniversário"))
        assertTrue(Mensagens.dePost(ErroApi(ErroApi.Tipo.SERVIDOR, "limite_aniversario")).contains("3 vezes"))
        assertTrue("aniversario_invalido" in br.com.jrlemedev.estagram.rede.SupabaseApi.CODIGOS_DO_BANCO)
        assertTrue("limite_aniversario" in br.com.jrlemedev.estagram.rede.SupabaseApi.CODIGOS_DO_BANCO)
    }

    @Test fun notificacao_de_aniversario_abre_o_cartao_e_usa_so_texto_limpo() {
        val n = br.com.jrlemedev.estagram.rede.NotificacaoApp(
            id = id, tipo = "aniversario", criadoEm = "2026-12-28T03:05:00Z", lida = false, atorNome = "Maria", atorUsuario = "maria", postId = id, texto = "Hoje é aniversário de Maria",
        )
        val r = TextoNotificacao.montar(n)
        assertEquals("Hoje é aniversário de Maria", r.frase)
        assertEquals(DestinoNotificacao.Post(id), r.destino)
    }

    @Test fun grade_do_mes_comeca_no_domingo_e_respeita_bissexto() {
        val dez = LogicaAniversarios.grade(MesAno(2026, 12))
        assertEquals(2, dez.vazios) // 1º de dezembro de 2026 é terça
        assertEquals(31, dez.dias)
        assertEquals(29, LogicaAniversarios.grade(MesAno(2028, 2)).dias)
        assertEquals(28, LogicaAniversarios.grade(MesAno(2027, 2)).dias)
        assertEquals(0, LogicaAniversarios.grade(MesAno(2026, 2)).vazios) // 1º de fevereiro de 2026 é domingo
    }

    @Test fun rotulos_do_resumo_e_do_icone_de_data() {
        assertEquals("28 de dezembro", LogicaAniversarios.rotuloHoje(12, 28))
        assertEquals("dez", LogicaAniversarios.mesCurto(12))
        assertEquals("mar", LogicaAniversarios.mesCurto(3))
    }

    @Test fun textos_do_campo_de_data_seguem_o_prototipo() {
        assertEquals("Só dia e mês. Só você e seus seguidores mútuos veem a data.", LogicaAniversarios.NOTA_PRIVACIDADE)
        assertEquals("Até 3 alterações em 30 dias. Apagar não conta.", LogicaAniversarios.LIMITE_TEXTO)
        assertEquals("Escolha um dia válido para o mês selecionado.", LogicaAniversarios.AVISO_DIA_INVALIDO)
    }
}
