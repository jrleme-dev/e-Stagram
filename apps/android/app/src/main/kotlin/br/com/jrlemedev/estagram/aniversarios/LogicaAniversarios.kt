package br.com.jrlemedev.estagram.aniversarios

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull

/** Data de aniversário (ticket 69): só dia e mês, sem ano. Quem decide permissão, teto e cartão é o banco; o app só valida o formato. */
data class DataAniversario(val mes: Int, val dia: Int)

/** Uma linha de "Aniversariantes do mês" (`aniversariantes_do_mes`): só vem quem é o próprio usuário ou seguidor mútuo. */
data class Aniversariante(val perfilId: String, val usuario: String, val nome: String, val dia: Int, val eu: Boolean, val hoje: Boolean, val postId: String?)

/** Mês e ano mostrados no menu "Aniversariantes do mês". */
data class MesAno(val ano: Int, val mes: Int)

interface FonteAniversarios {
    /** `public.aniversario_do_perfil`: vazio quando não há data ou quando a pessoa não pode ver (não é a própria nem mútua). */
    suspend fun aniversarioDoPerfil(perfilId: String): DataAniversario?
    suspend fun salvarAniversario(mes: Int, dia: Int)
    suspend fun removerAniversario()
    suspend fun aniversariantesDoMes(ano: Int, mes: Int): List<Aniversariante>
    suspend fun marcarCartaoVisto(postId: String)
    suspend fun ocultarCartao(postId: String)
}

object LogicaAniversarios {
    /** Item do boletim que apresenta o recurso: só nele o popup pede a data (mesma regra da web). */
    const val TITULO_ITEM_BOLETIM = "Aniversários"
    const val INVITE = "Deixe seu parabéns nos comentários."
    const val NOTA_PRIVACIDADE = "Só dia e mês. Só você e seus seguidores mútuos veem a data."
    const val LIMITE_TEXTO = "Até 3 alterações em 30 dias. Apagar não conta."
    const val AVISO_DIA_INVALIDO = "Escolha um dia válido para o mês selecionado."

    val MESES = listOf("janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro")

    private val UUID = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    private val USUARIO = Regex("^[a-z0-9_.]{3,30}$")
    private val DIA_ISO = Regex("^\\d{4}-\\d{2}-\\d{2}$")

    fun ehUuid(v: String) = UUID.matches(v)

    /** Dias que o mês aceita (fevereiro aceita 29: quem nasceu em 29/02 comemora em 28/02 nos anos comuns, regra do banco). */
    fun diasDoMes(mes: Int): Int = when (mes) { 2 -> 29; 4, 6, 9, 11 -> 30; else -> 31 }

    /** Data válida ou nulo (mês 1–12 e dia existente). */
    fun lerData(mes: Int?, dia: Int?): DataAniversario? {
        if (mes == null || dia == null || mes !in 1..12 || dia !in 1..diasDoMes(mes)) return null
        return DataAniversario(mes, dia)
    }

    /** "15 de março"; o dia 1 vira "1º de março". */
    fun rotulo(d: DataAniversario): String = "${if (d.dia == 1) "1º" else d.dia.toString()} de ${MESES[d.mes - 1]}"

    /** "dezembro de 2026" (título do menu do mês). */
    /** Abreviação de três letras para o ícone de data ("dez"). */
    fun mesCurto(mes: Int): String = MESES[mes - 1].take(3)

    /** "28 de dezembro", sem o "1º" do rótulo de data (usado em "Hoje, 28 de dezembro"). */
    fun rotuloHoje(mes: Int, dia: Int): String = "$dia de ${MESES[mes - 1]}"

    /** Grade do calendário do mês: células vazias antes do dia 1 (semana começa no domingo) e o total de dias. */
    data class GradeMes(val vazios: Int, val dias: Int)
    fun grade(m: MesAno): GradeMes {
        val ym = java.time.YearMonth.of(m.ano, m.mes)
        return GradeMes(ym.atDay(1).dayOfWeek.value % 7, ym.lengthOfMonth())
    }

    fun tituloMes(m: MesAno): String = "${MESES[m.mes - 1]} de ${m.ano}"

    /** Mês anterior/seguinte, ou nulo fora do intervalo aceito pelo banco (2020 a 2100). */
    fun mesVizinho(m: MesAno, delta: Int): MesAno? {
        val total = m.ano * 12 + (m.mes - 1) + delta
        val n = MesAno(total / 12, total % 12 + 1)
        return n.takeIf { it.ano in 2020..2100 }
    }

    fun primeiroNome(nome: String): String = nome.trim().split(Regex("\\s+")).firstOrNull()?.takeIf { it.isNotEmpty() } ?: nome

    /** Texto fixo do cartão (decidido no desenho do ticket): um nome ou o agrupado. */
    fun tituloCartao(nomes: List<String>): String = if (nomes.size == 1) "Hoje é aniversário de ${nomes[0]}" else "Aniversariantes de hoje"

    /** O popup do boletim só pede a data se o boletim tiver o item de aniversários e a pessoa ainda não tiver informado uma. */
    fun deveAperguntar(itens: List<String>, jaTemData: Boolean): Boolean = !jaTemData && TITULO_ITEM_BOLETIM in itens

    /** Linha de `aniversario_do_perfil` (lista com 0 ou 1 item). Formato inesperado = sem data. */
    fun lerDataDoPerfil(bruto: String): DataAniversario? {
        val raiz = try { Json.parseToJsonElement(bruto) } catch (_: Exception) { return null }
        val o = (raiz as? JsonArray)?.firstOrNull() as? JsonObject ?: return null
        return lerData(o.inteiro("mes"), o.inteiro("dia"))
    }

    /** Lista de `aniversariantes_do_mes`: descarta linha fora do formato em vez de derrubar a tela. */
    fun lerLista(bruto: String): List<Aniversariante> {
        val raiz = try { Json.parseToJsonElement(bruto) } catch (_: Exception) { return emptyList() }
        val lista = raiz as? JsonArray ?: return emptyList()
        return lista.mapNotNull { e ->
            val o = e as? JsonObject ?: return@mapNotNull null
            val id = o.texto("perfil_id")?.takeIf { ehUuid(it) } ?: return@mapNotNull null
            val usuario = o.texto("usuario")?.takeIf { USUARIO.matches(it) } ?: return@mapNotNull null
            val nome = o.texto("nome")?.takeIf { it.isNotBlank() && it.length <= 120 } ?: return@mapNotNull null
            val dia = o.inteiro("dia")?.takeIf { it in 1..31 } ?: return@mapNotNull null
            val eu = o.booleano("eu") ?: return@mapNotNull null
            val hoje = o.booleano("hoje") ?: return@mapNotNull null
            val postBruto = o["post_id"]
            val post = if (postBruto is JsonPrimitive && postBruto.isString) postBruto.content.takeIf { ehUuid(it) } ?: return@mapNotNull null else null
            Aniversariante(id, usuario, nome, dia, eu, hoje, post)
        }.take(200)
    }

    /** Agrupa por dia, em ordem. */
    fun porDia(lista: List<Aniversariante>): List<Pair<Int, List<Aniversariante>>> = lista.groupBy { it.dia }.toSortedMap().map { (d, l) -> d to l }

    fun diaIsoValido(v: String) = DIA_ISO.matches(v)

    private fun JsonObject.texto(chave: String): String? = (this[chave] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
    private fun JsonObject.inteiro(chave: String): Int? = (this[chave] as? JsonPrimitive)?.takeIf { !it.isString }?.intOrNull
    private fun JsonObject.booleano(chave: String): Boolean? = (this[chave] as? JsonPrimitive)?.takeIf { !it.isString }?.booleanOrNull
}
