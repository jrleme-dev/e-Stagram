package br.com.jrlemedev.estagram.eventos

import br.com.jrlemedev.estagram.rede.DadosEvento
import br.com.jrlemedev.estagram.rede.ErroApi
import br.com.jrlemedev.estagram.sessao.Mensagens
import br.com.jrlemedev.estagram.sessao.dePost
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.TextStyle
import java.util.Locale

/** Campos do formulário como a pessoa os preenche (datas e horas já escolhidas nos seletores, sempre no horário de Brasília). */
data class CamposEvento(
    val titulo: String = "",
    val descricao: String = "",
    val diaInteiro: Boolean = false,
    val dataInicio: LocalDate? = null,
    val horaInicio: LocalTime? = null,
    val dataFim: LocalDate? = null,
    val horaFim: LocalTime? = null,
    val local: String = "",
    val link: String = "",
    val endereco: String = "",
)

data class ErrosEvento(
    val titulo: String? = null, val descricao: String? = null, val inicio: String? = null,
    val fim: String? = null, val local: String? = null, val link: String? = null, val endereco: String? = null,
) {
    val vazio: Boolean get() = titulo == null && descricao == null && inicio == null && fim == null && local == null && link == null && endereco == null
}

sealed interface ResultadoFormEvento {
    data class Pronto(val dados: DadosEvento) : ResultadoFormEvento
    data class Invalido(val erros: ErrosEvento) : ResultadoFormEvento
}

/** O que a pessoa digitou nos campos de data e hora (texto), antes de virar [CamposEvento]. */
data class TextosEvento(
    val titulo: String = "",
    val descricao: String = "",
    val diaInteiro: Boolean = false,
    val dataInicio: String = "",
    val horaInicio: String = "",
    val dataFim: String = "",
    val horaFim: String = "",
    val local: String = "",
    val link: String = "",
    val endereco: String = "",
)

enum class SituacaoEvento { PROXIMO, ANDAMENTO, ENCERRADO, CANCELADO }

/**
 * Regras de eventos que não dependem de tela. Espelham a web (`features/eventos/tipos.ts`); o banco confere tudo de novo,
 * aqui só se evita mandar lixo e se mostram as datas no horário de Brasília.
 */
object LogicaEventos {
    const val TITULO_MIN = 3
    const val TITULO_MAX = 120
    const val DESCRICAO_MAX = 2000
    const val LOCAL_MIN = 2
    const val LOCAL_MAX = 120
    const val LINK_MAX = 300
    const val ENDERECO_MIN = 5
    const val ENDERECO_MAX = 200
    const val ALT_MAX = 200

    /** Brasília (sem horário de verão desde 2019): é nele que o banco calcula véspera e "no dia". */
    val FUSO: ZoneId = ZoneId.of("America/Sao_Paulo")
    private val PT = Locale.forLanguageTag("pt-BR")
    private val DATA_CURTA = DateTimeFormatter.ofPattern("dd/MM/yyyy", PT)
    private val DIA_MES = DateTimeFormatter.ofPattern("dd/MM", PT)
    private val HORA = DateTimeFormatter.ofPattern("HH:mm", PT)
    private val CONTROLE_LINHA = Regex("[\\u0000-\\u0008\\u000B-\\u001F\\u007F\\u202A-\\u202E\\u2066-\\u2069]")
    private val CONTROLE_TEXTO = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u202A-\\u202E\\u2066-\\u2069]")
    private val LINK = Regex("^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^\\s<>\"']*)?$")
    private const val DOIS_ANOS_S = 2L * 365 * 24 * 3600
    private const val TRINTA_E_UM_DIAS_S = 31L * 24 * 3600

    private fun pontos(t: String) = t.codePointCount(0, t.length)

    /** Link de evento: só https, sem usuário@ nem espaço. Qualquer outra coisa não vira botão. */
    fun linkSeguro(v: String?): String? = v?.takeIf { it.isNotEmpty() && it.length <= LINK_MAX && LINK.matches(it) }

    /** Endereço vindo do banco: uma linha, 5 a 200 caracteres, sem controle nem inversão de leitura; senão, "sem endereço". */
    fun enderecoSeguro(v: String?): String? {
        val t = v?.trim() ?: return null
        val n = pontos(t)
        return t.takeIf { n in ENDERECO_MIN..ENDERECO_MAX && '\n' !in t && !CONTROLE_LINHA.containsMatchIn(t) }
    }

    /** Busca no mapa (https), usada quando nenhum app de mapas aceita o `geo:`. Só o endereço, codificado; domínio fixo. */
    fun linkMapa(endereco: String): String =
        "https://www.google.com/maps/search/?api=1&query=" + java.net.URLEncoder.encode(endereco, "UTF-8").replace("+", "%20")

    /** `geo:0,0?q=` abre o app de mapas preferido da pessoa com a busca pelo endereço. */
    fun uriGeo(endereco: String): String = "geo:0,0?q=" + java.net.URLEncoder.encode(endereco, "UTF-8").replace("+", "%20")

    fun instante(iso: String): Instant = OffsetDateTime.parse(iso).toInstant()

    private fun noFuso(data: LocalDate, hora: LocalTime): Instant = LocalDateTime.of(data, hora).atZone(FUSO).toInstant()

    fun validar(c: CamposEvento, agora: Instant): ResultadoFormEvento {
        var titulo: String? = null
        var descricao: String? = null
        var inicioErro: String? = null
        var fimErro: String? = null
        var local: String? = null
        var link: String? = null
        var enderecoErro: String? = null

        val t = c.titulo.trim()
        if (pontos(t) < TITULO_MIN) titulo = "Dê um título de pelo menos 3 caracteres."
        else if (pontos(t) > TITULO_MAX || CONTROLE_LINHA.containsMatchIn(t) || '\n' in t) titulo = "Use até $TITULO_MAX caracteres, em uma linha."
        val d = c.descricao.trim()
        if (pontos(d) > DESCRICAO_MAX || CONTROLE_TEXTO.containsMatchIn(c.descricao)) descricao = "A descrição passa de $DESCRICAO_MAX caracteres ou tem caracteres não permitidos."
        val l = c.local.trim()
        if (pontos(l) < LOCAL_MIN) local = "Informe o local."
        else if (pontos(l) > LOCAL_MAX || CONTROLE_LINHA.containsMatchIn(l) || '\n' in l) local = "Use até $LOCAL_MAX caracteres, em uma linha."
        val en = c.endereco.trim()
        if (en.isNotEmpty() && enderecoSeguro(en) == null) {
            enderecoErro = "Informe o endereço completo (de $ENDERECO_MIN a $ENDERECO_MAX caracteres, em uma linha) ou deixe em branco."
        }
        val lk = c.link.trim()
        if (lk.isNotEmpty() && linkSeguro(lk) == null) link = "Use um endereço https:// completo, sem espaços nem usuário@."

        val meiaNoite = LocalTime.MIDNIGHT
        val inicio: Instant? = c.dataInicio?.let { dia ->
            if (c.diaInteiro) noFuso(dia, meiaNoite) else c.horaInicio?.let { noFuso(dia, it) }
        }
        if (inicio == null) inicioErro = if (c.diaInteiro) "Escolha a data." else "Escolha a data e a hora de início."

        var fim: Instant? = null
        var dataFimUsada: LocalDate? = null
        val temFim = c.dataFim != null || (!c.diaInteiro && c.horaFim != null)
        if (temFim) {
            // Sem data final, o término vale para o mesmo dia do início.
            val dFim = c.dataFim ?: c.dataInicio
            dataFimUsada = dFim
            fim = dFim?.let { dia -> if (c.diaInteiro) noFuso(dia, meiaNoite) else c.horaFim?.let { noFuso(dia, it) } }
            if (fim == null) fimErro = if (c.diaInteiro) "Escolha uma data final válida." else "Escolha a data e a hora de término."
            else if (inicio != null) {
                val invalido = if (c.diaInteiro) dFim!! < c.dataInicio!! else !fim.isAfter(inicio)
                if (invalido) fimErro = "O término precisa ser depois do início."
            }
        }
        if (inicio != null && fimErro == null) {
            val termina: Instant = if (c.diaInteiro) noFuso((dataFimUsada ?: c.dataInicio!!).plusDays(1), meiaNoite) else (fim ?: inicio)
            if (!termina.isAfter(agora)) inicioErro = "O evento precisa terminar no futuro."
            if (inicio.epochSecond > agora.epochSecond + DOIS_ANOS_S) inicioErro = "Escolha uma data nos próximos 2 anos."
            if (fim != null && fim.epochSecond - inicio.epochSecond > TRINTA_E_UM_DIAS_S) fimErro = "A duração máxima é de 30 dias."
        }
        val erros = ErrosEvento(titulo, descricao, inicioErro, fimErro, local, link, enderecoErro)
        if (!erros.vazio || inicio == null) return ResultadoFormEvento.Invalido(erros)
        return ResultadoFormEvento.Pronto(
            DadosEvento(
                titulo = t, descricao = d, inicio = inicio.toString(), fim = fim?.toString(), diaInteiro = c.diaInteiro,
                local = l, link = lk.ifEmpty { null }, endereco = en,
            ),
        )
    }


    // --- Campos de data e hora digitados (dd/MM/aaaa e HH:mm) ---

    /** Só dígitos, até 8, com as barras no lugar: "23122026" vira "23/12/2026". */
    fun mascaraData(entrada: String): String {
        val d = entrada.filter { it in '0'..'9' }.take(8)
        return buildString {
            d.forEachIndexed { i, ch -> if (i == 2 || i == 4) append('/'); append(ch) }
        }
    }

    /** Só dígitos, até 4, com os dois-pontos: "1430" vira "14:30". */
    fun mascaraHora(entrada: String): String {
        val d = entrada.filter { it in '0'..'9' }.take(4)
        return if (d.length <= 2) d else d.substring(0, 2) + ":" + d.substring(2)
    }

    fun lerData(texto: String): LocalDate? = try {
        val p = texto.trim().split("/")
        if (p.size != 3 || p[2].length != 4) null else LocalDate.of(p[2].toInt(), p[1].toInt(), p[0].toInt()) // 31/02 lança e vira null
    } catch (_: Exception) { null }

    fun lerHora(texto: String): LocalTime? = try {
        val p = texto.trim().split(":")
        if (p.size != 2 || p[0].length != 2 || p[1].length != 2) null else LocalTime.of(p[0].toInt(), p[1].toInt())
    } catch (_: Exception) { null }

    fun textoData(d: LocalDate): String = DATA_CURTA.format(d)
    fun textoHora(h: LocalTime): String = HORA.format(h)

    /** Data e hora (no horário de Brasília) de um instante, para preencher o formulário de edição. */
    fun partesDe(iso: String): Pair<LocalDate, LocalTime> {
        val z = instante(iso).atZone(FUSO)
        return z.toLocalDate() to z.toLocalTime().withSecond(0).withNano(0)
    }

    /**
     * Valida o que foi digitado: campo preenchido mas fora do formato vira erro no próprio campo
     * (não é tratado como "vazio"); campo vazio de fim é permitido.
     */
    fun validarTextos(t: TextosEvento, agora: Instant): ResultadoFormEvento {
        val dI = lerData(t.dataInicio)
        val hI = lerHora(t.horaInicio)
        val dF = lerData(t.dataFim)
        val hF = lerHora(t.horaFim)
        val resultado = validar(
            CamposEvento(
                t.titulo, t.descricao, t.diaInteiro, dI, if (t.diaInteiro) null else hI,
                dF, if (t.diaInteiro) null else hF, t.local, t.link, t.endereco,
            ),
            agora,
        )
        val inicioRuim = t.dataInicio.isNotBlank() && dI == null || !t.diaInteiro && t.horaInicio.isNotBlank() && hI == null
        val fimRuim = t.dataFim.isNotBlank() && dF == null || !t.diaInteiro && t.horaFim.isNotBlank() && hF == null
        if (!inicioRuim && !fimRuim) return resultado
        val base = (resultado as? ResultadoFormEvento.Invalido)?.erros ?: ErrosEvento()
        return ResultadoFormEvento.Invalido(
            base.copy(
                inicio = if (inicioRuim) "Use a data como dd/mm/aaaa e a hora como hh:mm." else base.inicio,
                fim = if (fimRuim) "Use a data como dd/mm/aaaa e a hora como hh:mm." else base.fim,
            ),
        )
    }

    private val MES_ANO = DateTimeFormatter.ofPattern("MMMM 'de' yyyy", PT)

    /** Título do grupo da lista: "Dezembro de 2026". */
    fun mesAno(iso: String): String = try {
        MES_ANO.format(instante(iso).atZone(FUSO)).replaceFirstChar { it.uppercase(PT) }
    } catch (_: Exception) { "" }

    /** Agrupa linhas consecutivas pelo mês do início (a lista já vem ordenada do banco). */
    fun <T> agruparPorMes(itens: List<T>, inicio: (T) -> String): List<Pair<String, List<T>>> {
        val grupos = ArrayList<Pair<String, MutableList<T>>>()
        for (i in itens) {
            val mes = mesAno(inicio(i))
            val ultimo = grupos.lastOrNull()
            if (ultimo != null && ultimo.first == mes) ultimo.second.add(i) else grupos.add(mes to mutableListOf(i))
        }
        return grupos
    }

    // --- Rótulos (sempre no horário de Brasília) ---

    private fun dataDe(iso: String): LocalDate = instante(iso).atZone(FUSO).toLocalDate()
    private fun horaDe(iso: String): String = HORA.format(instante(iso).atZone(FUSO))
    fun dataCurta(iso: String): String = DATA_CURTA.format(instante(iso).atZone(FUSO))
    fun diaDoMes(iso: String): String = "%02d".format(dataDe(iso).dayOfMonth)
    fun mesCurto(iso: String): String = dataDe(iso).month.getDisplayName(TextStyle.SHORT, PT).replace(".", "").uppercase(PT)
    fun diaDaSemana(iso: String): String =
        dataDe(iso).dayOfWeek.getDisplayName(TextStyle.FULL, PT).replaceFirstChar { it.uppercase(PT) }

    /** "Quarta-feira, 24/12/2026 · 14:00 – 17:00", "… · Dia inteiro" ou intervalo de dias. */
    fun rotuloQuando(inicio: String, fim: String?, diaInteiro: Boolean, comSemana: Boolean = true): String = try {
        val sem = if (comSemana) "${diaDaSemana(inicio)}, " else ""
        when {
            diaInteiro && fim != null && dataDe(fim) != dataDe(inicio) -> "$sem${dataCurta(inicio)} a ${dataCurta(fim)} · Dia inteiro"
            diaInteiro -> "$sem${dataCurta(inicio)} · Dia inteiro"
            fim == null -> "$sem${dataCurta(inicio)} · ${horaDe(inicio)}"
            dataDe(fim) == dataDe(inicio) -> "$sem${dataCurta(inicio)} · ${horaDe(inicio)} – ${horaDe(fim)}"
            else -> "$sem${dataCurta(inicio)} ${horaDe(inicio)} – ${dataCurta(fim)} ${horaDe(fim)}"
        }
    } catch (_: Exception) { "" }

    /** "terça-feira, 23/12 às 17:00": horário de um lembrete. */
    fun rotuloInstante(iso: String): String = try {
        "${diaDaSemana(iso).replaceFirstChar { it.lowercase(PT) }}, ${DIA_MES.format(instante(iso).atZone(FUSO))} às ${horaDe(iso)}"
    } catch (_: Exception) { "" }

    fun situacao(estado: String, inicio: String, terminaEm: String, agora: Instant): SituacaoEvento = try {
        when {
            estado == "cancelado" -> SituacaoEvento.CANCELADO
            !instante(terminaEm).isAfter(agora) -> SituacaoEvento.ENCERRADO
            !instante(inicio).isAfter(agora) -> SituacaoEvento.ANDAMENTO
            else -> SituacaoEvento.PROXIMO
        }
    } catch (_: Exception) { SituacaoEvento.ENCERRADO }

    /** Cada opção do lembrete só liga enquanto o horário dela não passou (o banco confere de novo). */
    fun opcaoDisponivel(instanteIso: String?, agora: Instant): Boolean = try {
        instanteIso != null && instante(instanteIso).isAfter(agora)
    } catch (_: Exception) { false }

    /** Rótulo da opção "Na véspera": 17h; dia inteiro avisa às 8h do dia, então só existe "no dia". */
    fun rotuloVespera(): String = "Na véspera (17h)"
    fun rotuloNoDia(diaInteiro: Boolean): String = if (diaInteiro) "No dia (8h)" else "No dia (1 hora antes)"

    fun rotuloSituacao(s: SituacaoEvento): String? = when (s) {
        SituacaoEvento.ANDAMENTO -> "Acontecendo agora"
        SituacaoEvento.ENCERRADO -> "Encerrado"
        SituacaoEvento.CANCELADO -> "Cancelado"
        SituacaoEvento.PROXIMO -> null
    }

    /**
     * Início e fim para o app de calendário (CalendarContract). Dia inteiro pede meia-noite UTC do primeiro dia e meia-noite UTC
     * depois do último; sem fim, o evento dura 1 hora.
     */
    fun intervaloParaCalendario(inicio: String, fim: String?, diaInteiro: Boolean): Pair<Long, Long> {
        val i = instante(inicio)
        return if (diaInteiro) {
            val primeiro = dataDe(inicio)
            val ultimo = fim?.let { dataDe(it) }?.takeIf { it >= primeiro } ?: primeiro
            primeiro.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli() to ultimo.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli()
        } else {
            i.toEpochMilli() to (fim?.let { instante(it) } ?: i.plusSeconds(3600)).toEpochMilli()
        }
    }
}

/** Frases fixas para erros de eventos. Nunca mostram texto vindo do servidor. */
fun Mensagens.deEvento(e: ErroApi): String = when (e.codigo) {
    "titulo_invalido" -> "Confira o título (de 3 a 120 caracteres, em uma linha)."
    "local_invalido" -> "Confira o local (de 2 a 120 caracteres, em uma linha)."
    "descricao_invalida" -> "A descrição passa de 2000 caracteres ou tem caracteres não permitidos."
    "link_invalido" -> "O link precisa começar com https:// e não pode ter espaços nem usuário@."
    "datas_invalidas" -> "Confira as datas: o término deve ser depois do início e o evento precisa terminar no futuro."
    "capa_invalida" -> "Não foi possível usar a capa. Escolha outra imagem."
    "limite_eventos" -> "Você atingiu o limite de eventos criados nas últimas 24 horas. Tente de novo mais tarde."
    "limite_eventos_ativos" -> "Você já tem 2 eventos em andamento. Espere um terminar ou cancele um para criar outro."
    "limite_acoes" -> "Muitas ações em pouco tempo. Tente de novo em instantes."
    "limite_lembretes" -> "Você atingiu o limite de 200 lembretes ativos."
    "sem_permissao" -> "Você não tem permissão para esta ação."
    "evento_cancelado" -> "Este evento foi cancelado."
    "evento_encerrado" -> "Este evento já terminou."
    "evento_nao_encontrado" -> "Este evento não está mais disponível."
    "evento_invalido" -> "Não foi possível salvar. Atualize a tela e tente de novo."
    "lembrete_passado" -> "O horário desta opção já passou."
    "lembrete_invalido" -> "Escolha uma opção de lembrete."
    "motivo_invalido" -> "Informe um motivo de 3 a 300 caracteres."
    "perfil_nao_encontrado" -> "Não há membro ativo com esse @usuário."
    "acao_nao_permitida" -> "Não há membro ativo com esse @usuário."
    else -> dePost(e)
}
