package br.com.jrlemedev.estagram.feed

import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

object Tempo {
    private val data = DateTimeFormatter.ofPattern("dd/MM/yyyy", Locale.forLanguageTag("pt-BR"))

    /** "agora", "5 min", "3 h", "2 d" e, depois de uma semana, a data. Texto inválido vira vazio. */
    fun relativo(iso: String, agora: Instant, zona: ZoneId = ZoneId.systemDefault()): String {
        val instante = try { OffsetDateTime.parse(iso).toInstant() } catch (_: Exception) { return "" }
        val s = Duration.between(instante, agora).seconds
        return when {
            s < 60 -> "agora"
            s < 3600 -> "${s / 60} min"
            s < 86_400 -> "${s / 3600} h"
            s < 7 * 86_400 -> "${s / 86_400} d"
            else -> data.format(instante.atZone(zona))
        }
    }
}
