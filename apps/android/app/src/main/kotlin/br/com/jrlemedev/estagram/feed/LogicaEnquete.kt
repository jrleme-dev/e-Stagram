package br.com.jrlemedev.estagram.feed

import java.time.Instant
import java.time.OffsetDateTime

/** Regras de apresentação e de digitação das enquetes. Quem decide voto, limite e visibilidade do resultado é o banco. */
object LogicaEnquete {
    const val OPCOES_MIN = 2
    const val OPCOES_MAX = 4
    const val LIMITE_OPCAO = 40
    const val DURACAO_PADRAO_MIN = 1440
    val DURACOES = listOf(60 to "1 hora", 360 to "6 horas", 1440 to "1 dia", 4320 to "3 dias", 10080 to "7 dias")

    sealed interface ResultadoOpcoes {
        data class Ok(val opcoes: List<String>) : ResultadoOpcoes
        data class Erro(val mensagem: String) : ResultadoOpcoes
    }

    private fun pontos(t: String) = t.codePointCount(0, t.length)

    /** Limpa os espaços, ignora as vazias e confere quantidade, tamanho e repetição. */
    fun validarOpcoes(brutas: List<String>): ResultadoOpcoes {
        val ops = brutas.map { it.trim().replace(Regex("\\s+"), " ") }.filter { it.isNotEmpty() }
        return when {
            ops.size < OPCOES_MIN -> ResultadoOpcoes.Erro("A enquete precisa de pelo menos 2 opções.")
            ops.size > OPCOES_MAX -> ResultadoOpcoes.Erro("No máximo 4 opções.")
            ops.any { pontos(it) > LIMITE_OPCAO || it.any { c -> c.code < 32 || c.code == 127 } } ->
                ResultadoOpcoes.Erro("Cada opção pode ter até $LIMITE_OPCAO caracteres.")
            ops.map { it.lowercase() }.toSet().size != ops.size -> ResultadoOpcoes.Erro("As opções não podem se repetir.")
            else -> ResultadoOpcoes.Ok(ops)
        }
    }

    /** Percentuais inteiros que somam 100 (maior resto). Sem votos, tudo 0. */
    fun percentuais(votos: List<Int>): List<Int> {
        val total = votos.sum()
        if (total <= 0) return votos.map { 0 }
        val brutos = votos.map { it * 100.0 / total }
        val base = brutos.map { kotlin.math.floor(it).toInt() }.toMutableList()
        var falta = 100 - base.sum()
        for (i in brutos.indices.sortedWith(compareByDescending<Int> { brutos[it] - kotlin.math.floor(brutos[it]) }.thenBy { it })) {
            if (falta <= 0) break
            base[i]++; falta--
        }
        return base
    }

    fun rotuloVotos(n: Int) = if (n == 1) "1 voto" else "$n votos"

    /** "Encerra em 3 h", "Encerra em 12 min", "Encerrada". Data ilegível vira "Encerrada" (o banco é quem decide de verdade). */
    fun restante(encerraEm: String, agora: Instant): String {
        val fim = try { OffsetDateTime.parse(encerraEm).toInstant() } catch (_: Exception) { return "Encerrada" }
        val ms = fim.toEpochMilli() - agora.toEpochMilli()
        if (ms <= 0) return "Encerrada"
        val min = (ms + 59_999) / 60_000
        if (min < 60) return "Encerra em $min min"
        val h = min / 60
        return if (h < 48) "Encerra em $h h" else "Encerra em ${h / 24} dias"
    }

    fun aberta(e: br.com.jrlemedev.estagram.rede.EnqueteApp, agora: Instant): Boolean =
        !e.encerrada && restante(e.encerraEm, agora) != "Encerrada"
}
