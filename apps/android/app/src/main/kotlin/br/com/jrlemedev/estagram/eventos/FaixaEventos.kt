package br.com.jrlemedev.estagram.eventos

import br.com.jrlemedev.estagram.rede.LembreteEvento
import br.com.jrlemedev.estagram.rede.ResumoEventoApp
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

/** Selo do cartão da faixa. O texto sempre acompanha a cor. */
data class Proximidade(val tipo: Tipo, val rotulo: String) {
    enum class Tipo { AGORA, HOJE, AMANHA, DIAS }
}

/**
 * Regras da faixa "Próximos eventos" no topo do feed (ticket 70). Espelha `features/eventos/faixa.ts` da web: lógica pura sobre
 * a lista que o banco já autorizou, com os dias contados no calendário de Brasília.
 */
object FaixaEventos {
    const val DIAS = 14L
    const val MAXIMO = 5
    private val HORA = DateTimeFormatter.ofPattern("HH:mm")

    private fun dia(iso: String): LocalDate = LogicaEventos.instante(iso).atZone(LogicaEventos.FUSO).toLocalDate()
    private fun hora(iso: String): String = HORA.format(LogicaEventos.instante(iso).atZone(LogicaEventos.FUSO))

    /** Dias entre hoje e o início (negativo = começou em outro dia). */
    fun diasAte(inicio: String, agora: Instant): Long =
        ChronoUnit.DAYS.between(agora.atZone(LogicaEventos.FUSO).toLocalDate(), dia(inicio))

    private class Candidato(val e: ResumoEventoApp, val antigo: Boolean, val inicio: Instant)

    /**
     * Em andamento ou começando até D+14, no máximo 5. Quem começou antes de hoje vai para o fim (um evento de 30 dias não pode
     * ocupar o primeiro lugar o mês inteiro). O corte é a última etapa. Data ilegível fica de fora.
     */
    fun selecionar(itens: List<ResumoEventoApp>, agora: Instant): List<ResumoEventoApp> =
        itens.mapNotNull { e ->
            try {
                val dias = diasAte(e.inicio, agora)
                if (e.estado != "ativo" || !LogicaEventos.instante(e.terminaEm).isAfter(agora) || dias > DIAS) null
                else Candidato(e, dias < 0, LogicaEventos.instante(e.inicio))
            } catch (_: Exception) { null }
        }.sortedWith(compareBy<Candidato> { it.antigo }.thenBy { it.inicio }.thenBy { it.e.id }).take(MAXIMO).map { it.e }

    fun proximidade(inicio: String, agora: Instant): Proximidade {
        if (!LogicaEventos.instante(inicio).isAfter(agora)) return Proximidade(Proximidade.Tipo.AGORA, "Acontecendo agora")
        val d = diasAte(inicio, agora)
        return when {
            d <= 0 -> Proximidade(Proximidade.Tipo.HOJE, "Hoje")
            d == 1L -> Proximidade(Proximidade.Tipo.AMANHA, "Amanhã")
            else -> Proximidade(Proximidade.Tipo.DIAS, "Em $d dias")
        }
    }

    /** "09:00 – 11:00", "14:00 · até 02/01 às 17:00", "Dia inteiro · até 02/01" (a data do início já está no quadro ao lado). */
    fun horarioCurto(inicio: String, fim: String?, diaInteiro: Boolean): String = try {
        val diaFim = fim?.let { dia(it) }?.takeIf { it != dia(inicio) }?.let { FiltroEventos.diaCurto(it) }
        when {
            diaInteiro -> if (diaFim != null) "Dia inteiro · até $diaFim" else "Dia inteiro"
            fim == null -> hora(inicio)
            diaFim != null -> "${hora(inicio)} · até $diaFim às ${hora(fim)}"
            else -> "${hora(inicio)} – ${hora(fim)}"
        }
    } catch (_: Exception) { "" }

    /** Sem lembrete salvo e com os dois horários vencidos, o botão não teria o que fazer. */
    fun podeLembrar(lembrete: LembreteEvento, instanteVespera: String?, instanteNoDia: String?, agora: Instant): Boolean =
        lembrete.ativo || LogicaEventos.opcaoDisponivel(instanteVespera, agora) || LogicaEventos.opcaoDisponivel(instanteNoDia, agora)
}
