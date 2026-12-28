package br.com.jrlemedev.estagram.eventos

import br.com.jrlemedev.estagram.rede.ResumoEventoApp
import java.text.Normalizer
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Uma célula do calendário: o dia do mês e a data completa (aaaa-mm-dd, horário de Brasília). */
data class DiaDoMes(val data: LocalDate, val numero: Int)

/** O mês pronto para desenhar: células vazias antes do dia 1 (domingo = 0) e os dias. */
data class GradeMes(val vazios: Int, val dias: List<DiaDoMes>)

/**
 * Busca por título ou local e filtro por dia de início (ticket 67). Espelha `features/eventos/filtro.ts` da web:
 * tudo em memória, sobre a lista que o banco já liberou para a pessoa; nada vai ao servidor nem fica guardado.
 */
object FiltroEventos {
    /** Tamanho máximo do texto da busca (igual ao da web). */
    const val BUSCA_MAX = 60
    private val PT = Locale.forLanguageTag("pt-BR")
    private val MARCAS = Regex("\\p{Mn}+")
    private val MES_ANO = DateTimeFormatter.ofPattern("MMMM 'de' yyyy", PT)

    /** Minúsculas, sem acento, sem espaços nas pontas: "Café" e "cafe" se encontram. */
    fun normalizar(texto: String): String =
        MARCAS.replace(Normalizer.normalize(texto, Normalizer.Form.NFD), "").lowercase(PT).trim()

    /** Dia de início do evento no horário de Brasília. Data ilegível vira null (o evento só não entra no filtro por dia). */
    fun diaDe(iso: String): LocalDate? = try { LogicaEventos.instante(iso).atZone(LogicaEventos.FUSO).toLocalDate() } catch (_: Exception) { null }

    /** Aplica busca e dia. Sem nenhum dos dois, devolve a própria lista. */
    fun filtrar(itens: List<ResumoEventoApp>, busca: String, dia: LocalDate?): List<ResumoEventoApp> {
        val termo = normalizar(busca.take(BUSCA_MAX))
        if (termo.isEmpty() && dia == null) return itens
        return itens.filter { e ->
            (termo.isEmpty() || normalizar(e.titulo + " " + e.local).contains(termo)) && (dia == null || diaDe(e.inicio) == dia)
        }
    }

    fun diasComEvento(itens: List<ResumoEventoApp>): Set<LocalDate> = itens.mapNotNull { diaDe(it.inicio) }.toSet()

    /** Mês que o calendário mostra ao abrir: o atual se tiver evento; senão o do primeiro evento; senão o atual. */
    fun mesInicial(itens: List<ResumoEventoApp>, hoje: LocalDate): YearMonth {
        val atual = YearMonth.from(hoje)
        val dias = diasComEvento(itens)
        if (dias.any { YearMonth.from(it) == atual }) return atual
        val primeiro = itens.firstNotNullOfOrNull { diaDe(it.inicio) }
        return if (primeiro != null) YearMonth.from(primeiro) else atual
    }

    fun gradeDoMes(mes: YearMonth): GradeMes {
        val vazios = mes.atDay(1).dayOfWeek.value % 7 // segunda = 1 … domingo = 7 → domingo vira 0
        return GradeMes(vazios, (1..mes.lengthOfMonth()).map { DiaDoMes(mes.atDay(it), it) })
    }

    /** "Janeiro de 2027". */
    fun rotuloMes(mes: YearMonth): String = MES_ANO.format(mes).replaceFirstChar { it.uppercase(PT) }

    /** "06/01", como no chip "Limpar filtro". */
    fun diaCurto(dia: LocalDate): String = "%02d/%02d".format(dia.dayOfMonth, dia.monthValue)

    /** Destaque da lista: o que está acontecendo agora; senão, o primeiro ativo. Só na aba Próximos. */
    fun destaque(itens: List<ResumoEventoApp>, agora: java.time.Instant, abaProximos: Boolean): ResumoEventoApp? {
        if (!abaProximos) return null
        return itens.firstOrNull { LogicaEventos.situacao(it.estado, it.inicio, it.terminaEm, agora) == SituacaoEvento.ANDAMENTO }
            ?: itens.firstOrNull { it.estado == "ativo" }
    }
}
