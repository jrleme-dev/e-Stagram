package br.com.jrlemedev.estagram.festivos

import br.com.jrlemedev.estagram.design.DataFestiva
import br.com.jrlemedev.estagram.design.EstagramFestivos
import br.com.jrlemedev.estagram.design.RegraFestiva
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.contentOrNull
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

/** Data extra criada pela Administração (sempre com uma paleta já aprovada; sem cor livre). */
data class FestivoExtra(val id: String, val nome: String, val saudacao: String?, val paleta: String, val inicio: LocalDate, val fim: LocalDate)

/** Exceções vindas do banco: datas padrão desligadas ("id:anoDeInício") e extras. O calendário em si vive no código. */
data class Excecoes(val desligadas: Set<String> = emptySet(), val extras: List<FestivoExtra> = emptyList()) {
    companion object { val NENHUMA = Excecoes() }
}

/** O tema do dia, já resolvido (padrão ou extra). */
data class FestivoDoDia(
    /** Chave única de dispensa: "natal" ou "extra:<uuid>". */
    val chave: String,
    val data: DataFestiva,
    val nome: String,
    val saudacao: String?,
    val apoio: String?,
    val banner: Boolean,
    val inicio: LocalDate,
    val fim: LocalDate,
) {
    val paletaId: String get() = data.id
}

/**
 * Calendário dos temas festivos (mesma regra de apps/web/src/lib/festivos.ts e da referência packages/design-tokens/scripts/calendario.mjs;
 * o teste confere contra festivos-casos.json). "Hoje" é sempre a data de Brasília. Exceção malformada é ignorada, nunca quebra a tela.
 */
object CalendarioFestivo {
    val FUSO: ZoneId = ZoneId.of("America/Sao_Paulo")

    fun hojeBrasilia(agora: ZonedDateTime = ZonedDateTime.now(FUSO)): LocalDate = agora.withZoneSameInstant(FUSO).toLocalDate()

    /** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
    fun pascoa(ano: Int): LocalDate {
        val a = ano % 19; val b = ano / 100; val c = ano % 100
        val d = b / 4; val e = b % 4; val f = (b + 8) / 25; val g = (b - f + 1) / 3
        val h = (19 * a + b - d - g + 15) % 30
        val i = c / 4; val k = c % 4
        val l = (32 + 2 * e + 2 * i - h - k) % 7
        val m = (a + 11 * h + 22 * l) / 451
        val mes = (h + l - 7 * m + 114) / 31
        val dia = (h + l - 7 * m + 114) % 31 + 1
        return LocalDate.of(ano, mes, dia)
    }

    /** [n]-ésimo [diaSemana] (0 = domingo) do mês. */
    fun enesimo(ano: Int, mes: Int, diaSemana: Int, n: Int): LocalDate {
        val primeiro = LocalDate.of(ano, mes, 1)
        val delta = (diaSemana - primeiro.dayOfWeek.value % 7 + 7) % 7
        return primeiro.plusDays((delta + 7L * (n - 1)))
    }

    /** Janela [início, fim] (inclusive) da data que COMEÇA no ano dado. */
    fun janela(d: DataFestiva, ano: Int): Pair<LocalDate, LocalDate> = when (val r = d.regra) {
        is RegraFestiva.Fixa -> {
            val fimAno = if (r.fim < r.inicio) ano + 1 else ano
            LocalDate.parse("$ano-${r.inicio}") to LocalDate.parse("$fimAno-${r.fim}")
        }
        is RegraFestiva.Pascoa -> pascoa(ano).let { it.minusDays(r.antes.toLong()) to it.plusDays(r.depois.toLong()) }
        is RegraFestiva.Enesimo -> enesimo(ano, r.mes, r.diaSemana, r.n).let { it.minusDays(r.antes.toLong()) to it.plusDays(r.depois.toLong()) }
    }

    fun chaveDesligada(id: String, anoInicio: Int) = "$id:$anoInicio"

    fun dataPorId(id: String): DataFestiva? = EstagramFestivos.datas.firstOrNull { it.id == id }

    /** O extra do admin vence a padrão; entre duas padrão vale a que começou por último. */
    fun festivoDoDia(hoje: LocalDate, ex: Excecoes = Excecoes.NENHUMA): FestivoDoDia? {
        var melhor: Triple<DataFestiva, LocalDate, LocalDate>? = null
        for (d in EstagramFestivos.datas) {
            for (a in listOf(hoje.year - 1, hoje.year)) {
                if (chaveDesligada(d.id, a) in ex.desligadas) continue
                val (ini, fim) = janela(d, a)
                if (hoje >= ini && hoje <= fim && (melhor == null || ini > melhor.second)) melhor = Triple(d, ini, fim)
            }
        }
        var extra: FestivoExtra? = null
        for (e in ex.extras) {
            if (dataPorId(e.paleta) == null) continue
            if (hoje >= e.inicio && hoje <= e.fim && (extra == null || e.inicio > extra.inicio)) extra = e
        }
        if (extra != null) {
            val saud = extra.saudacao?.trim()?.takeIf { it.isNotEmpty() }
            return FestivoDoDia("extra:${extra.id}", dataPorId(extra.paleta)!!, extra.nome, saud, null, saud != null, extra.inicio, extra.fim)
        }
        val (d, ini, fim) = melhor ?: return null
        return FestivoDoDia(d.id, d, d.nome, d.saudacao, d.apoio, d.banner, ini, fim)
    }

    /** Chave de dispensa da faixa: por conta, por data e pelo ano em que o período começa (vale também em 1º de janeiro). */
    fun chaveDispensa(uid: String, f: FestivoDoDia) = "festivo_dispensa:$uid:${f.chave}:${f.inicio.year}"

    private val RE_UUID = Regex("^[0-9a-fA-F-]{36}$")
    private val RE_DESLIGADA = Regex("^[A-Za-z]{2,20}:\\d{4}$")

    /** Lê as exceções do JSON do banco; qualquer coisa fora do formato é descartada. */
    fun lerExcecoes(bruto: String?): Excecoes {
        if (bruto.isNullOrBlank()) return Excecoes.NENHUMA
        val raiz = try { Json.parseToJsonElement(bruto) as? JsonObject } catch (_: Exception) { null } ?: return Excecoes.NENHUMA
        val desligadas = (raiz["desligadas"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }
            .filter { RE_DESLIGADA.matches(it) }.take(80).toSet()
        val extras = (raiz["extras"] as? JsonArray).orEmpty().take(40).mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            fun s(k: String) = (o[k] as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull
            val id = s("id")?.takeIf { RE_UUID.matches(it) } ?: return@mapNotNull null
            val nome = s("nome") ?: return@mapNotNull null
            val paleta = s("paleta")?.takeIf { dataPorId(it) != null } ?: return@mapNotNull null
            val ini = s("inicio")?.let { runCatching { LocalDate.parse(it) }.getOrNull() } ?: return@mapNotNull null
            val fim = s("fim")?.let { runCatching { LocalDate.parse(it) }.getOrNull() } ?: return@mapNotNull null
            FestivoExtra(id, nome.take(40), s("saudacao")?.trim()?.takeIf { it.isNotEmpty() }?.take(60), paleta, ini, fim)
        }
        return Excecoes(desligadas, extras)
    }

}
